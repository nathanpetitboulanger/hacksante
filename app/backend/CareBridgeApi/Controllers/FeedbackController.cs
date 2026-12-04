using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using static CareBridgeApi.Services.RelaisPhrases;

namespace CareBridgeApi.Controllers;

/// <summary>"Retour du soir" (spec §3.4, §4.4). Owner: task B4.</summary>
[Route("api/children/{id}/feedbacks")]
public class FeedbackController : RelaisControllerBase
{
    private static readonly HashSet<string> Slots = new(Enumerable.Range(1, 9).Select(i => $"S{i}"));
    private static readonly string[] LowMoments = { "none", "small", "big" };
    private static readonly string[] SleepValues = { "good", "medium", "bad" };

    /// <summary>A tag repeated in at least this many of the last <see cref="PatternWindow"/> feedbacks → memory proposal.</summary>
    private const int PatternThreshold = 3;
    private const int PatternWindow = 7;

    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly IDayService _day;
    private readonly Vocab _vocab;

    public FeedbackController(CareBridgeDbContext db, IClock clock, IDayService day, Vocab vocab)
    {
        _db = db;
        _clock = clock;
        _day = day;
        _vocab = vocab;
    }

    /// <summary>Latest evening feedbacks, newest first.</summary>
    [HttpGet]
    public async Task<ActionResult<List<FeedbackDto>>> List(string id, [FromQuery] int? take, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var n = Math.Clamp(take ?? 30, 1, 200);
        var rows = await _db.EveningFeedbacks.AsNoTracking()
            .Where(f => f.ChildId == id)
            .OrderByDescending(f => f.Date).ThenByDescending(f => f.CreatedAt)
            .Take(n)
            .ToListAsync(ct);
        var names = await PersonaNamesAsync(ct);
        return Ok(rows.Select(f => ToDto(f, names)).ToList());
    }

    /// <summary>Saves an evening feedback; returns thanks, tomorrow's tip and an optional memory proposal.</summary>
    /// <remarks>One feedback per persona, child and day: sending again the same evening updates it.</remarks>
    [HttpPost]
    public async Task<ActionResult<FeedbackResultDto>> Create(string id, [FromBody] FeedbackCreateDto request, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var child = await _db.ChildProfiles.AsNoTracking().FirstOrDefaultAsync(c => c.ChildId == id, ct);
        if (child is null) return NotFoundProblem("Enfant introuvable.");
        if (Validate(request) is { } invalid)
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Retour à compléter", detail: invalid);

        var persona = Persona.Persona!;
        var date = request.Date == default ? _clock.Today : request.Date;
        var tired = request.TiredSlots.Select(s => s.Trim().ToUpperInvariant()).Where(Slots.Contains).Distinct().OrderBy(s => s).ToList();
        var low = request.LowMoment.Trim().ToLowerInvariant();
        var tags = request.Tags.Select(t => t.Trim()).Where(t => _vocab.Find(t, "DECLENCHEUR") is not null).Distinct().ToList();
        var helped = request.Helped.Select(t => t.Trim()).Where(t => _vocab.Find(t, "DESESCALADE") is not null).Distinct().ToList();

        var row = await _db.EveningFeedbacks.FirstOrDefaultAsync(
            f => f.ChildId == id && f.Date == date && f.PersonaId == persona.PersonaId && f.Source == "APP", ct);
        if (row is null)
        {
            row = new EveningFeedback { ChildId = id, PersonaId = persona.PersonaId, Date = date, Source = "APP" };
            _db.EveningFeedbacks.Add(row);
        }
        row.Mood = request.Mood;
        row.TiredSlots = tired.Count == 0 ? null : string.Join(';', tired);
        row.LowMoment = low;
        row.LowSlot = low == "none" || string.IsNullOrWhiteSpace(request.LowSlot) ? null : request.LowSlot.Trim().ToUpperInvariant();
        row.Sleep = request.Sleep.Trim().ToLowerInvariant();
        row.Tags = tags.Count == 0 ? null : string.Join(';', tags);
        row.Helped = helped.Count == 0 ? null : string.Join(';', helped);
        row.Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        row.ViaVoice = request.ViaVoice;
        row.CreatedAt = _clock.LiveNow;
        await _db.SaveChangesAsync(ct);

        var names = await PersonaNamesAsync(ct);
        return Ok(new FeedbackResultDto
        {
            Feedback = ToDto(row, names),
            Thanks = await ThanksAsync(child, persona, ct),
            TomorrowTip = await TipAsync(child, date, ct),
            MemoryProposal = await MemoryProposalAsync(child, ct),
        });
    }

    // ------------------------------------------------------------------

    private static string? Validate(FeedbackCreateDto? r)
    {
        if (r is null) return "Le retour est vide.";
        if (r.Mood is < 1 or > 5) return "Choisissez comment s'est passée la journée.";
        if (!LowMoments.Contains((r.LowMoment ?? string.Empty).Trim().ToLowerInvariant()))
            return "Indiquez s'il y a eu un coup de mou ou une montée de tension.";
        if (!SleepValues.Contains((r.Sleep ?? string.Empty).Trim().ToLowerInvariant()))
            return "Indiquez comment s'est passée la nuit.";
        if (r.LowSlot is { Length: > 0 } slot && !Slots.Contains(slot.Trim().ToUpperInvariant()))
            return "Ce moment de la journée est inconnu.";
        if (r.Note is { Length: > 2000 }) return "Le message est un peu long (2 000 caractères au plus).";
        r.TiredSlots ??= new();
        r.Tags ??= new();
        r.Helped ??= new();
        return null;
    }

    /// <summary>"Merci Nadia. C'est noté, et ça aidera Valérie demain." (§7.7).</summary>
    private async Task<string> ThanksAsync(ChildProfile child, Persona persona, CancellationToken ct)
    {
        var referent = child.ReferentId is null ? null
            : await _db.StaffMembers.AsNoTracking().FirstOrDefaultAsync(s => s.StaffId == child.ReferentId, ct);
        var helps = referent is null || referent.StaffId == persona.StaffId ? "l'équipe" : referent.FirstName;
        return $"Merci {persona.FirstName}. C'est noté, et ça aidera {helps} demain.";
    }

    /// <summary>B2's tip (§4.6) when available; otherwise a minimal builder of the same rules (2, 3, 4).</summary>
    private async Task<TipDto> TipAsync(ChildProfile child, DateOnly date, CancellationToken ct)
    {
        try
        {
            var tip = await _day.GetTipAsync(child.ChildId, date, ct);
            if (tip is not null && !string.IsNullOrWhiteSpace(tip.Text)) return tip;
        }
        catch (NotImplementedException)
        {
            // B2 not merged yet.
        }
        return await FallbackTipAsync(child, date, ct);
    }

    private async Task<TipDto> FallbackTipAsync(ChildProfile child, DateOnly date, CancellationToken ct)
    {
        var now = _clock.LiveNow;
        var rows = await _db.Incidents.AsNoTracking()
            .Where(i => i.ChildId == child.ChildId && i.IncidentDate <= now && i.StrategyCodes != null)
            .Select(i => new { i.StrategyCodes, i.Outcome })
            .ToListAsync(ct);
        var stats = rows
            .SelectMany(i => PersonaContext.SplitCodes(i.StrategyCodes).Distinct()
                .Select(c => (Code: c, Helped: i.Outcome == "DESESCALADE_REUSSIE")))
            .GroupBy(x => x.Code)
            .Select(g => (Code: g.Key, Tried: g.Count(), Helped: g.Count(x => x.Helped)))
            .Where(s => s.Tried >= 2 && _vocab.Find(s.Code, "DESESCALADE")?.Polarity == "do")
            .OrderByDescending(s => (s.Helped + 1.0) / (s.Tried + 2)).ThenByDescending(s => s.Tried).ThenBy(s => s.Code)
            .ToList();
        var fileHelps = PersonaContext.SplitCodes(child.KnownHelpCodes);
        var top3 = stats.Select(s => s.Code).Concat(fileHelps).Distinct().Take(3).ToList();
        var best = top3.FirstOrDefault() ?? "STR_PRESENCE_CALME";
        var name = child.FirstName;

        TipDto Action(string code, string lead)
        {
            var e = _vocab.Find(code, "DESESCALADE");
            var action = e?.Action ?? _vocab.Label(code, "DESESCALADE");
            var s = stats.FirstOrDefault(x => x.Code == code);
            var why = s.Code is not null
                ? $"A aidé {name} {s.Helped} fois sur {s.Tried}."
                : fileHelps.Contains(code) ? $"Noté dans le plan de crise {Elide("de", name)}." : "Aide souvent au DITEP.";
            return new TipDto
            {
                Text = (lead + " " + (lead.EndsWith(':') ? LowerFirst(action) : action)).Trim(),
                Why = why,
                Icon = e?.Icon ?? "lightbulb",
                ActionCode = code,
            };
        }

        // Rule 2: an event of tone "tension" today or yesterday (the child's, the unit's or the establishment's).
        var yesterday = date.AddDays(-1);
        var events = await _db.LifeEvents.AsNoTracking()
            .Where(e => (e.Date == date || e.Date == yesterday)
                        && (e.ChildId == child.ChildId || (e.ChildId == null && (e.UnitId == child.UnitId || e.UnitId == null))))
            .OrderByDescending(e => e.Date)
            .ToListAsync(ct);
        var tense = events.FirstOrDefault(e => _vocab.Find(e.Type, "TYPE_EVENEMENT")?.Tone == "tension");
        if (tense is not null)
        {
            var label = _vocab.Find(tense.Type, "TYPE_EVENEMENT")?.Simple ?? tense.Type;
            var when = tense.Date == date ? "aujourd'hui" : "hier";
            return Action(best, $"{label} {when}.");
        }

        // Rule 3: tomorrow is not a DITEP day for this child.
        var tomorrow = date.AddDays(1);
        var calendar = await _db.CalendarDays.AsNoTracking().FirstOrDefaultAsync(d => d.Date == tomorrow, ct);
        var presence = PersonaContext.SplitCodes(child.PresenceDays);
        var abbr = tomorrow.DayOfWeek switch
        {
            DayOfWeek.Monday => "LUN", DayOfWeek.Tuesday => "MAR", DayOfWeek.Wednesday => "MER",
            DayOfWeek.Thursday => "JEU", DayOfWeek.Friday => "VEN", DayOfWeek.Saturday => "SAM", _ => "DIM",
        };
        var ditepTomorrow = calendar?.Status == "OUVERT" && (presence.Count == 0 || presence.Contains(abbr));
        if (!ditepTomorrow)
        {
            var code = top3.Contains("STR_ANTICIPATION_VISUELLE") ? "STR_ANTICIPATION_VISUELLE" : best;
            return Action(code, $"Demain, pas de DITEP. Gardez les repères{Thin}:");
        }

        // Rule 4: the child's best strategy with its evidence.
        return Action(best, string.Empty);
    }

    /// <summary>"Relais a remarqué : …" when the same tag is in ≥ 3 of the last 7 feedbacks (not saved: the user decides).</summary>
    private async Task<MemoryNoteDto?> MemoryProposalAsync(ChildProfile child, CancellationToken ct)
    {
        var recent = await _db.EveningFeedbacks.AsNoTracking()
            .Where(f => f.ChildId == child.ChildId)
            .OrderByDescending(f => f.Date).ThenByDescending(f => f.CreatedAt)
            .Take(PatternWindow)
            .Select(f => f.Tags)
            .ToListAsync(ct);
        var repeated = recent
            .SelectMany(t => PersonaContext.SplitCodes(t).Distinct())
            .GroupBy(t => t)
            .Select(g => (Code: g.Key, Count: g.Count()))
            .Where(x => x.Count >= PatternThreshold)
            .OrderByDescending(x => x.Count).ThenBy(x => x.Code)
            .FirstOrDefault();
        if (repeated.Code is null) return null;

        var label = _vocab.Label(repeated.Code, "DECLENCHEUR");
        var text = $"{UpperFirst(child.FirstName)} réagit souvent {ReactsTo(repeated.Code, label)}.";
        if (await _db.MemoryNotes.AnyAsync(m => m.ChildId == child.ChildId && m.Text == text, ct)) return null;
        return new MemoryNoteDto
        {
            Id = 0,
            Text = text,
            Kind = "ai",
            Source = $"Relais (IA) · d'après {repeated.Count} de vos {recent.Count} derniers retours",
            CreatedOn = _clock.LiveNow,
            Pinned = false,
        };
    }

    private async Task<Dictionary<string, string>> PersonaNamesAsync(CancellationToken ct) =>
        await _db.Personas.AsNoTracking().ToDictionaryAsync(p => p.PersonaId, p => p.FirstName, ct);

    private static FeedbackDto ToDto(EveningFeedback f, Dictionary<string, string> names) => new()
    {
        Id = f.Id,
        ChildId = f.ChildId,
        Date = f.Date,
        Mood = f.Mood,
        TiredSlots = PersonaContext.SplitCodes(f.TiredSlots),
        LowMoment = f.LowMoment,
        LowSlot = f.LowSlot,
        Sleep = f.Sleep,
        Tags = PersonaContext.SplitCodes(f.Tags),
        Helped = PersonaContext.SplitCodes(f.Helped),
        Note = f.Note,
        ViaVoice = f.ViaVoice,
        AuthorName = f.PersonaId is not null && names.TryGetValue(f.PersonaId, out var n) ? n : null,
        CreatedAt = f.CreatedAt,
    };
}
