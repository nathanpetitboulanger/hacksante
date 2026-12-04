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
            MemoryProposal = await MemoryProposalAsync(child, tired, ct),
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

    /// <summary>Tomorrow's tip (spec §4.6), built by B2's TipService through the day service.</summary>
    private async Task<TipDto> TipAsync(ChildProfile child, DateOnly date, CancellationToken ct) =>
        await _day.GetTipAsync(child.ChildId, date, ct) ?? new TipDto();

    /// <summary>"Relais a remarqué : …" when the same tag is in ≥ 3 of the last 7 feedbacks (not saved: the user decides).</summary>
    private async Task<MemoryNoteDto?> MemoryProposalAsync(ChildProfile child, List<string> tiredNow, CancellationToken ct)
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
        if (repeated.Code is not null)
        {
            var label = _vocab.Label(repeated.Code, "DECLENCHEUR");
            var text = $"{UpperFirst(child.FirstName)} réagit souvent {ReactsTo(repeated.Code, label)}.";
            if (!await _db.MemoryNotes.AnyAsync(m => m.ChildId == child.ChildId && m.Text == text, ct))
                return Proposal(text, $"Relais (IA) · d'après {repeated.Count} de vos {recent.Count} derniers retours");
        }
        return await TiredProposalAsync(child, tiredNow, ct);
    }

    /// <summary>
    /// "Axel est souvent fatigué à midi." when the same slot is marked tired in ≥ 3 feedbacks of the
    /// last 14 days (the window the day ribbon uses for "Fatigue notée N soirs à ce moment").
    /// Only slots marked tired in the feedback just sent: the proposal follows what the parent said tonight.
    /// </summary>
    private async Task<MemoryNoteDto?> TiredProposalAsync(ChildProfile child, List<string> tiredNow, CancellationToken ct)
    {
        var from = _clock.Today.AddDays(-13);
        var rows = await _db.EveningFeedbacks.AsNoTracking()
            .Where(f => f.ChildId == child.ChildId && f.Date >= from && f.Date <= _clock.Today)
            .Select(f => f.TiredSlots)
            .ToListAsync(ct);
        var repeated = rows
            .SelectMany(t => PersonaContext.SplitCodes(t).Distinct())
            .Where(tiredNow.Contains)
            .GroupBy(t => t)
            .Select(g => (Slot: g.Key, Count: g.Count()))
            .Where(x => x.Count >= PatternThreshold)
            .OrderByDescending(x => x.Count).ThenBy(x => x.Slot)
            .ToList();
        foreach (var (slot, count) in repeated)
        {
            var text = $"{UpperFirst(child.FirstName)} est souvent fatigué{Fr.E(child.Sex)} {Fr.SlotWhen(slot)}.";
            if (await _db.MemoryNotes.AnyAsync(m => m.ChildId == child.ChildId && m.Text == text, ct)) continue;
            return Proposal(text, $"Relais (IA) · fatigue notée {count} soirs ces deux dernières semaines");
        }
        return null;
    }

    private MemoryNoteDto Proposal(string text, string source) => new()
    {
        Id = 0,
        Text = text,
        Kind = "ai",
        Source = source,
        CreatedOn = _clock.LiveNow,
        Pinned = false,
    };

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
