using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Services;

/// <summary>
/// Referent review of episodes noted in the app (spec §8.2 P1-4): the « À relire » list on Suivi, « Valider »
/// and « Corriger ». Only episodes with <c>Source</c> APP or FAMILLE are reviewable; Excel rows are the file.
/// </summary>
public interface IReviewService
{
    /// <summary>APP / FAMILLE episodes of the child not reviewed yet, newest first.</summary>
    Task<List<PendingEpisodeDto>> GetPendingAsync(string childId, CancellationToken ct = default);

    /// <summary>Child of an episode (for the access check), null when unknown.</summary>
    Task<string?> GetEpisodeChildIdAsync(int episodeId, CancellationToken ct = default);

    /// <summary>Marks the episode reviewed by the current persona, applying <paramref name="corrected"/> first when given.</summary>
    Task<EpisodeDto?> ReviewAsync(int episodeId, EpisodeDraftDto? corrected, CancellationToken ct = default);
}

public class ReviewService : IReviewService
{
    public static readonly string[] ReviewableSources = { "APP", GeneratedSeeder.SourceFamily };
    private static readonly string[] Outcomes = { ChildFacts.Calmed, ChildFacts.NoHarmCrisis, ChildFacts.BrokeOut };

    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;

    public ReviewService(CareBridgeDbContext db, IClock clock, Vocab vocab, PersonaContext persona)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _persona = persona;
    }

    public async Task<List<PendingEpisodeDto>> GetPendingAsync(string childId, CancellationToken ct = default)
    {
        var facts = await ChildFacts.LoadAsync(_db, _clock, childId, ct);
        if (facts is null) return new List<PendingEpisodeDto>();
        var pending = facts.Episodes
            .Where(e => ReviewableSources.Contains(e.Source) && e.ReviewedAt is null)
            .OrderByDescending(e => e.IncidentDate).ThenByDescending(e => e.IncidentId)
            .ToList();
        if (pending.Count == 0) return new List<PendingEpisodeDto>();

        var sessionIds = pending.Select(e => e.CrisisSessionId).OfType<int>().ToList();
        var sessions = await _db.CrisisSessions.AsNoTracking()
            .Where(s => sessionIds.Contains(s.Id)).ToDictionaryAsync(s => s.Id, ct);
        var personaIds = sessions.Values.Select(s => s.PersonaId).OfType<string>().Distinct().ToList();
        var personas = await _db.Personas.AsNoTracking()
            .Where(p => personaIds.Contains(p.PersonaId)).ToDictionaryAsync(p => p.PersonaId, ct);

        var mapper = new EpisodeMapper(facts, _vocab, _persona, _clock);
        return pending.Select(i =>
        {
            var episode = mapper.Map(i);
            var session = i.CrisisSessionId is int sid && sessions.TryGetValue(sid, out var s) ? s : null;
            var author = session?.PersonaId is string pid && personas.TryGetValue(pid, out var p) ? p : null;
            return new PendingEpisodeDto
            {
                Episode = episode,
                Draft = DraftOf(i),
                RecordedBy = author?.FirstName ?? episode.Responder?.FirstName ?? "Un proche",
                RecordedByRole = author?.RoleLabel ?? episode.Responder?.RoleLabel,
                Via = session is null ? "famille" : session.Source == "manual" ? "ca-monte" : "veille",
                RecordedAt = session?.EndedAt ?? (i.CrisisSessionId is null ? i.IncidentDate : i.CreatedAt),
            };
        }).ToList();
    }

    public async Task<string?> GetEpisodeChildIdAsync(int episodeId, CancellationToken ct = default) =>
        await _db.Incidents.AsNoTracking().Where(i => i.IncidentId == episodeId).Select(i => i.ChildId).FirstOrDefaultAsync(ct);

    public async Task<EpisodeDto?> ReviewAsync(int episodeId, EpisodeDraftDto? corrected, CancellationToken ct = default)
    {
        var incident = await _db.Incidents
            .Include(i => i.IncidentBehaviours)
            .Include(i => i.IncidentTriggers)
            .Include(i => i.IncidentInterventions)
            .FirstOrDefaultAsync(i => i.IncidentId == episodeId, ct);
        if (incident is null) return null;
        if (!ReviewableSources.Contains(incident.Source))
            throw new CrisisRequestException(400, "Cet épisode vient du dossier : il n’est pas à relire.");

        var changed = corrected is not null && await ApplyAsync(incident, corrected, ct);
        incident.ReviewedBy = _persona.Persona?.FirstName ?? "L’équipe";
        incident.ReviewedAt = _clock.LiveNow;
        incident.ReviewCorrected = incident.ReviewCorrected || changed;
        await _db.SaveChangesAsync(ct);

        var facts = await ChildFacts.LoadAsync(_db, _clock, incident.ChildId, ct);
        var saved = facts?.Episodes.FirstOrDefault(e => e.IncidentId == episodeId);
        return facts is null || saved is null ? null : new EpisodeMapper(facts, _vocab, _persona, _clock).Map(saved);
    }

    /// <summary>The episode as journal chips (the same shape as the Veille draft), for the shared editor.</summary>
    public EpisodeDraftDto DraftOf(Incident i)
    {
        var strategies = ChildFacts.Codes(i.StrategyCodes);
        return new EpisodeDraftDto
        {
            TriggerCode = string.IsNullOrEmpty(i.TriggerCode) || i.TriggerCode == ChildFacts.Unidentified ? null : i.TriggerCode,
            SignCodes = ChildFacts.Codes(i.SignCodes),
            StrategyCodes = strategies,
            HelpedCodes = ChildFacts.IsCalmed(i) ? strategies.ToList() : new List<string>(),
            Outcome = string.IsNullOrEmpty(i.Outcome) ? ChildFacts.Calmed : i.Outcome!,
            TypeCode = i.ViolenceType ?? string.Empty,
            Minutes = Math.Max(1, i.DurationMinutes ?? 1),
            // DITEP rooms: the plain label, as the journal editor offers them.
            PlaceLabel = !string.IsNullOrEmpty(i.PlaceId)
                ? _vocab.Find(i.PlaceId, "LIEU")?.Simple ?? i.PlaceLabel ?? string.Empty
                : i.PlaceLabel ?? string.Empty,
            Lat = i.Lat,
            Lng = i.Lng,
        };
    }

    /// <summary>Applies the corrected chips to the incident (same rules as the Veille journal). True when something changed.</summary>
    private async Task<bool> ApplyAsync(Incident i, EpisodeDraftDto d, CancellationToken ct)
    {
        var outcome = (d.Outcome ?? string.Empty).Trim().ToUpperInvariant();
        if (!Outcomes.Contains(outcome))
            throw new CrisisRequestException(400, "Indiquez comment ça s’est terminé.");

        string? Known(string? code, string family) =>
            !string.IsNullOrWhiteSpace(code) && _vocab.Find(code.Trim(), family) is not null ? code.Trim() : null;
        var trigger = Known(d.TriggerCode, "DECLENCHEUR");
        var signs = (d.SignCodes ?? new()).Select(c => Known(c, "SIGNE_PRECURSEUR")).OfType<string>().Distinct().ToList();
        var helped = (d.HelpedCodes ?? new()).Select(c => Known(c, "DESESCALADE")).OfType<string>().Distinct().ToList();
        var strategies = (d.StrategyCodes ?? new()).Select(c => Known(c, "DESESCALADE")).OfType<string>()
            .Concat(helped).Distinct().ToList();
        var type = Known(d.TypeCode, "TYPE_VIOLENCE") ?? i.ViolenceType ?? string.Empty;
        var minutes = Math.Clamp(d.Minutes, 1, 600);

        var placeLabel = string.IsNullOrWhiteSpace(d.PlaceLabel) ? null : d.PlaceLabel.Trim();
        var place = placeLabel is null ? null
            : (await _db.Places.AsNoTracking().ToListAsync(ct)).FirstOrDefault(p =>
                string.Equals(p.Label, placeLabel, StringComparison.OrdinalIgnoreCase)
                || string.Equals(p.LabelSimple, placeLabel, StringComparison.OrdinalIgnoreCase));

        var before = DraftOf(i);
        var newTrigger = trigger ?? ChildFacts.Unidentified;
        var changed =
            (before.TriggerCode ?? ChildFacts.Unidentified) != newTrigger
            || !before.SignCodes.ToHashSet().SetEquals(signs)
            || !before.StrategyCodes.ToHashSet().SetEquals(strategies)
            || before.Outcome != outcome
            || before.Minutes != minutes
            || (before.TypeCode ?? "") != type
            || !string.Equals(before.PlaceLabel ?? "", placeLabel ?? "", StringComparison.Ordinal);
        if (!changed) return false;

        i.TriggerCode = newTrigger;
        i.SignCodes = signs.Count == 0 ? null : string.Join(';', signs);
        i.StrategyCodes = strategies.Count == 0 ? null : string.Join(';', strategies);
        i.DeescalationAttempted = strategies.Count > 0;
        i.Outcome = outcome;
        i.ActingOut = outcome == ChildFacts.BrokeOut;
        i.Gravity = outcome switch
        {
            ChildFacts.BrokeOut => Math.Max(2, i.Gravity ?? 2),
            ChildFacts.NoHarmCrisis => 1,
            _ => 0,
        };
        i.Severity = i.Gravity switch { 0 => "Low", 1 => "Medium", _ => "High" };
        i.ViolenceType = string.IsNullOrEmpty(type) ? null : type;
        i.DurationMinutes = minutes;
        i.PlaceLabel = placeLabel;
        i.PlaceId = place?.PlaceId;

        // Rebuild the colleague's junction rows so his analytics follow the correction.
        _db.RemoveRange(i.IncidentBehaviours);
        _db.RemoveRange(i.IncidentTriggers);
        _db.RemoveRange(i.IncidentInterventions);
        i.IncidentBehaviours.Clear();
        i.IncidentTriggers.Clear();
        i.IncidentInterventions.Clear();
        await CrisisService.AddJunctionsAsync(_db, _vocab, i, trigger, strategies, type, outcome, ct);
        return true;
    }
}
