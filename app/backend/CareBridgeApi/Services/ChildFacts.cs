using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Services;

/// <summary>
/// Everything the understanding services (insights, brief, day, tips) need about one child, loaded once per call.
/// Episodes include every source (EXCEL, FAMILLE, APP), oldest first.
/// </summary>
public sealed class ChildFacts
{
    public const string Calmed = "DESESCALADE_REUSSIE";
    public const string NoHarmCrisis = "CRISE_SANS_ATTEINTE";
    public const string BrokeOut = "PASSAGE_A_LACTE";
    public const string Unidentified = "NON_IDENTIFIE";
    public const string SelfHarmType = "VIO_SOI";
    public static readonly string[] SlotIds = { "S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "S9" };

    public ChildProfile Child { get; private init; } = null!;
    public Unit? Unit { get; private init; }
    public StaffMember? Referent { get; private init; }
    public List<Incident> Episodes { get; private init; } = new();
    public List<EveningFeedback> Feedbacks { get; private init; } = new();
    /// <summary>Events about the child, its unit (UNITE scope) and the whole establishment.</summary>
    public List<LifeEvent> Events { get; private init; } = new();
    public Dictionary<string, StaffMember> Staff { get; private init; } = new();
    public Dictionary<DateOnly, CalendarDay> Calendar { get; private init; } = new();
    public DateOnly? CalendarFirst { get; private init; }
    public DateOnly? CalendarLast { get; private init; }
    /// <summary>Unit rhythm: day code (LUN…) → slot → row.</summary>
    public Dictionary<string, Dictionary<string, WeeklyRhythm>> Rhythm { get; private init; } = new();
    /// <summary>Most frequent hours per slot across all units (home slots, closed days).</summary>
    public Dictionary<string, (TimeOnly Start, TimeOnly End)> DefaultHours { get; private init; } = new();
    public List<CircleContact> Circle { get; private init; } = new();
    public List<Persona> ParentPersonas { get; private init; } = new();

    public string Id => Child.ChildId;
    public string FirstName => Child.FirstName;
    public string? Sex => Child.Sex;
    public int? Age { get; private init; }

    public HashSet<string> FileTriggers { get; private init; } = new();
    public HashSet<string> FileSigns { get; private init; } = new();
    public List<string> FileHelps { get; private init; } = new();
    public HashSet<string> FileAvoid { get; private init; } = new();
    public HashSet<string> PresenceDays { get; private init; } = new();
    public HashSet<string> BoardingNights { get; private init; } = new();

    public static async Task<ChildFacts?> LoadAsync(CareBridgeDbContext db, IClock clock, string childId, CancellationToken ct)
    {
        var child = await db.ChildProfiles.AsNoTracking().FirstOrDefaultAsync(c => c.ChildId == childId, ct);
        if (child is null) return null;

        var unit = child.UnitId is null ? null : await db.Units.AsNoTracking().FirstOrDefaultAsync(u => u.UnitId == child.UnitId, ct);
        var staff = await db.StaffMembers.AsNoTracking().ToDictionaryAsync(s => s.StaffId, ct);
        var episodes = await db.Incidents.AsNoTracking()
            .Where(i => i.ChildId == childId)
            .OrderBy(i => i.IncidentDate).ThenBy(i => i.IncidentId)
            .ToListAsync(ct);
        var feedbacks = await db.EveningFeedbacks.AsNoTracking()
            .Where(f => f.ChildId == childId)
            .OrderBy(f => f.Date).ThenBy(f => f.CreatedAt)
            .ToListAsync(ct);
        var unitId = child.UnitId;
        var events = await db.LifeEvents.AsNoTracking()
            .Where(e => e.ChildId == childId
                        || (e.Scope == "UNITE" && e.UnitId == unitId)
                        || e.Scope == "ETABLISSEMENT")
            .OrderBy(e => e.Date).ThenBy(e => e.EventId)
            .ToListAsync(ct);
        var calendar = await db.CalendarDays.AsNoTracking().ToDictionaryAsync(d => d.Date, ct);
        var rhythmRows = await db.WeeklyRhythm.AsNoTracking().ToListAsync(ct);
        var circle = await db.CircleContacts.AsNoTracking()
            .Where(c => c.ChildId == childId).OrderBy(c => c.Order).ToListAsync(ct);
        var parents = (await db.Personas.AsNoTracking().Where(p => p.Audience == Audiences.Parent).ToListAsync(ct))
            .Where(p => PersonaContext.SplitCodes(p.ChildIds).Contains(childId, StringComparer.OrdinalIgnoreCase))
            .ToList();

        var defaults = rhythmRows
            .Where(r => r.Start is not null && r.End is not null)
            .GroupBy(r => r.Slot)
            .ToDictionary(g => g.Key, g => g.GroupBy(r => (r.Start!.Value, r.End!.Value))
                .OrderByDescending(x => x.Count()).First().Key);
        foreach (var (slot, start, end) in FallbackHours)
            defaults.TryAdd(slot, (start, end));

        return new ChildFacts
        {
            Child = child,
            Unit = unit,
            Referent = child.ReferentId is not null && staff.TryGetValue(child.ReferentId, out var r) ? r : null,
            Episodes = episodes,
            Feedbacks = feedbacks,
            Events = events,
            Staff = staff,
            Calendar = calendar,
            CalendarFirst = calendar.Count == 0 ? null : calendar.Keys.Min(),
            CalendarLast = calendar.Count == 0 ? null : calendar.Keys.Max(),
            Rhythm = rhythmRows.Where(x => x.UnitId == unitId)
                .GroupBy(x => x.Day)
                .ToDictionary(g => g.Key, g => g.GroupBy(x => x.Slot).ToDictionary(s => s.Key, s => s.First())),
            DefaultHours = defaults,
            Circle = circle,
            ParentPersonas = parents,
            Age = child.AgeAtStart ?? (child.BirthYear is int y ? clock.Today.Year - y : null),
            FileTriggers = PersonaContext.SplitCodes(child.KnownTriggerCodes).ToHashSet(),
            FileSigns = PersonaContext.SplitCodes(child.KnownSignCodes).ToHashSet(),
            FileHelps = PersonaContext.SplitCodes(child.KnownHelpCodes),
            FileAvoid = PersonaContext.SplitCodes(child.KnownAvoidCodes).ToHashSet(),
            PresenceDays = PersonaContext.SplitCodes(child.PresenceDays).ToHashSet(),
            BoardingNights = PersonaContext.SplitCodes(child.BoardingNights).ToHashSet(),
        };
    }

    private static readonly (string, TimeOnly, TimeOnly)[] FallbackHours =
    {
        ("S1", new(7, 0), new(8, 30)), ("S2", new(8, 30), new(9, 15)), ("S3", new(9, 15), new(12, 0)),
        ("S4", new(12, 0), new(13, 30)), ("S5", new(13, 30), new(16, 15)), ("S6", new(16, 15), new(17, 30)),
        ("S7", new(17, 30), new(21, 0)), ("S8", new(21, 0), new(22, 30)), ("S9", new(22, 30), new(7, 0)),
    };

    // ------------------------------------------------------------------
    // Small accessors
    // ------------------------------------------------------------------

    public static DateOnly DateOf(Incident i) => DateOnly.FromDateTime(i.IncidentDate);
    public static bool IsCalmed(Incident i) => i.Outcome == Calmed;
    public static bool IsBrokeOut(Incident i) => i.Outcome == BrokeOut;
    public static bool AtDitep(Incident i) => !string.IsNullOrEmpty(i.PlaceId);
    public static List<string> Codes(string? joined) => PersonaContext.SplitCodes(joined);

    public static string SlotOf(Incident i) =>
        !string.IsNullOrEmpty(i.Slot) ? i.Slot! : SlotForTime(TimeOnly.FromDateTime(i.IncidentDate));

    /// <summary>Slot from the hour when an episode has none (app episodes).</summary>
    public static string SlotForTime(TimeOnly t) => t.Hour switch
    {
        < 7 => "S9",
        < 8 => "S1",
        _ when t < new TimeOnly(9, 15) => "S2",
        < 12 => "S3",
        _ when t < new TimeOnly(13, 30) => "S4",
        _ when t < new TimeOnly(16, 15) => "S5",
        _ when t < new TimeOnly(17, 30) => "S6",
        < 21 => "S7",
        _ when t < new TimeOnly(22, 30) => "S8",
        _ => "S9",
    };

    public IEnumerable<Incident> FilterSource(string? source) =>
        string.IsNullOrWhiteSpace(source)
            ? Episodes
            : Episodes.Where(e => string.Equals(e.Source, source.Trim(), StringComparison.OrdinalIgnoreCase));

    public CalendarDay? CalendarOn(DateOnly d) => Calendar.TryGetValue(d, out var c) ? c : null;

    /// <summary>OUVERT | FERME | WEEKEND and the reason shown on the chip.</summary>
    public (string Status, string? Reason, bool PostHoliday) DayStatus(DateOnly d)
    {
        if (d.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) return ("WEEKEND", "Week-end", false);
        var c = CalendarOn(d);
        if (c is not null) return (c.Status, c.Status == "OUVERT" ? null : c.Reason ?? "Fermé", c.PostHoliday);
        if (CalendarLast is DateOnly last && d > last && d.Month is 7 or 8) return ("FERME", "Vacances d’été", false);
        return ("FERME", "Vacances", false);
    }

    /// <summary>True when the child is expected at the DITEP that day (open day and a presence day).</summary>
    public bool IsDitepDay(DateOnly d)
    {
        if (DayStatus(d).Status != "OUVERT") return false;
        if (Child.CareMode is "AMBULATOIRE") return false;
        return PresenceDays.Count == 0 || PresenceDays.Contains(Fr.DayCode(d.DayOfWeek));
    }

    /// <summary>calm | watch | tension | neutral, from the vocab tone of the event type (softened when favourable).</summary>
    public static string EventTone(LifeEvent e, Vocab vocab)
    {
        var tone = vocab.Find(e.Type, "TYPE_EVENEMENT")?.Tone ?? "neutral";
        if (e.Outcome == "FAVORABLE" && tone == "tension") return "watch";
        return tone;
    }

    /// <summary>
    /// Episodes the driver (transport audience) may see (minimisation, spec §3.3): the DITEP journal, app episodes at a
    /// DITEP place, and those a driver noted himself (in the taxi). Never the family's own notes, nor an app episode at
    /// home or elsewhere off site.
    /// </summary>
    public static bool VisibleToDriver(string? source, string? placeId, string? recordedByRole) =>
        source == "EXCEL"
        || (source == "APP" && (!string.IsNullOrEmpty(placeId) || string.Equals(recordedByRole, "TRANSPORT", StringComparison.OrdinalIgnoreCase)));

    public static bool VisibleTo(PersonaContext persona, Incident i) =>
        !persona.IsTransport || VisibleToDriver(i.Source, i.PlaceId, i.RecordedByRole);

    /// <summary>Drops the episodes the current audience must not see (the driver: see <see cref="VisibleToDriver"/>).</summary>
    public ChildFacts For(PersonaContext persona)
    {
        if (persona.IsTransport) Episodes.RemoveAll(e => !VisibleTo(persona, e));
        return this;
    }

    /// <summary>Events visible to the current audience: the driver only sees group-level and neutral individual ones.</summary>
    public IEnumerable<LifeEvent> VisibleEvents(PersonaContext persona) =>
        persona.IsTransport ? Events.Where(e => e.Scope != "INDIVIDUEL" || TransportSafeEvents.Contains(e.Type)) : Events;

    private static readonly HashSet<string> TransportSafeEvents = new()
    {
        "ABSENCE_REFERENT_EDUCATIF", "ARRIVEE_NOUVEAU_JEUNE", "DEPART_JEUNE", "REPRISE_APRES_VACANCES", "RENTREE",
    };

    public LifeEventDto EventDto(LifeEvent e, Vocab vocab, PersonaContext persona) => new()
    {
        Id = e.EventId,
        Date = e.Date,
        Scope = e.Scope,
        Type = GCode(vocab, e.Type, "TYPE_EVENEMENT"),
        Outcome = e.Outcome,
        Description = persona.IsTransport ? null : e.Description,
        Tone = EventTone(e, vocab),
    };

    /// <summary>A code with its label adapted to the child's pronouns.</summary>
    public CodeDto GCode(Vocab vocab, string code, string? family = null)
    {
        var dto = vocab.Code(code, family);
        dto.Label = Fr.Gender(dto.Label, Sex);
        return dto;
    }

    public string GLabel(Vocab vocab, string code, string? family = null) => Fr.Gender(vocab.Label(code, family), Sex);

    public string ReferentRoleLabel() =>
        Referent is null ? "Référent·e" : (Referent.Gender == "F" ? "sa référente" : "son référent");

    // ------------------------------------------------------------------
    // Statistics shared by insights, brief, tips
    // ------------------------------------------------------------------

    public sealed record StrategyStat(string Code, int Tried, int Helped)
    {
        public double Rate => Tried == 0 ? 0 : (double)Helped / Tried;
        /// <summary>Laplace-smoothed rate used for ranking (§4.5 item 3).</summary>
        public double Smoothed => (Helped + 1.0) / (Tried + 2.0);
    }

    public static Dictionary<string, StrategyStat> StrategyStats(IEnumerable<Incident> episodes)
    {
        var acc = new Dictionary<string, (int Tried, int Helped)>();
        foreach (var e in episodes)
        {
            var helped = IsCalmed(e);
            foreach (var code in Codes(e.StrategyCodes).Distinct())
            {
                acc.TryGetValue(code, out var v);
                acc[code] = (v.Tried + 1, v.Helped + (helped ? 1 : 0));
            }
        }
        return acc.ToDictionary(kv => kv.Key, kv => new StrategyStat(kv.Key, kv.Value.Tried, kv.Value.Helped));
    }

    /// <summary>
    /// Strategies that calm this child, best first: tried ≥ 2 times (every source), ranked by (helped + 1) / (tried + 2),
    /// never an "avoid" code; then the file's effective strategies not yet ranked (§4.5 item 3, §4.6 tips).
    /// </summary>
    public List<(string Code, StrategyStat Stat, bool FromFile)> RankedHelps(Vocab vocab)
    {
        var stats = StrategyStats(Episodes);
        var ranked = stats.Values
            .Where(s => s.Tried >= 2 && s.Helped > 0 && !FileAvoid.Contains(s.Code)
                        && vocab.Find(s.Code, "DESESCALADE")?.Polarity != "avoid")
            .OrderByDescending(s => s.Smoothed).ThenByDescending(s => s.Helped).ThenBy(s => s.Code)
            .Select(s => (s.Code, s, FromFile: FileHelps.Contains(s.Code)))
            .ToList();
        foreach (var code in FileHelps)
        {
            if (ranked.Any(r => r.Code == code) || FileAvoid.Contains(code)) continue;
            ranked.Add((code, stats.TryGetValue(code, out var s) ? s : new StrategyStat(code, 0, 0), true));
        }
        return ranked;
    }

    // ------------------------------------------------------------------
    // Contacts (who to call)
    // ------------------------------------------------------------------

    /// <summary>The child's circle in order, without the current persona; a referent + DITEP fallback when empty.</summary>
    public List<ContactDto> WhoToCall(PersonaContext persona, Vocab vocab)
    {
        var list = Circle
            .Where(c => c.PersonaId is null || !string.Equals(c.PersonaId, persona.PersonaId, StringComparison.OrdinalIgnoreCase))
            .Select(c => new ContactDto
            {
                Id = c.Id,
                Name = c.Name,
                Relation = c.Relation,
                Phone = c.Phone,
                NotifyOnCrisis = c.NotifyOnCrisis,
                CallIfNoFeedback = c.CallIfNoFeedback,
                Order = c.Order,
            })
            .ToList();
        if (list.Count > 0) return list;

        // No circle seeded for this child: the referent (Excel) and the establishment, through the DITEP switchboard.
        const string ditepPhone = "06 00 00 00 04";
        if (Referent is not null && !string.Equals(persona.Persona?.StaffId, Referent.StaffId, StringComparison.OrdinalIgnoreCase))
        {
            list.Add(new ContactDto
            {
                Id = -1,
                Name = Referent.FirstName,
                Relation = Fr.UpperFirst(ReferentRoleLabel()) + " au DITEP (via le standard)",
                Phone = ditepPhone,
                NotifyOnCrisis = true,
                Order = 1,
            });
        }
        list.Add(new ContactDto
        {
            Id = -2,
            Name = "DITEP « Les Crêtes »",
            Relation = "Standard de l’établissement",
            Phone = ditepPhone,
            Order = 2,
        });
        return list;
    }
}

/// <summary>
/// Establishment-wide success of each strategy over the Excel incidents (helped = DESESCALADE_REUSSIE).
/// The Excel never changes at runtime, so the result is cached for the process.
/// </summary>
public static class GlobalStrategyStats
{
    public const int MinTried = 5;
    private static Dictionary<string, ChildFacts.StrategyStat>? _cache;
    private static readonly SemaphoreSlim Gate = new(1, 1);

    public static async Task<Dictionary<string, ChildFacts.StrategyStat>> GetAsync(CareBridgeDbContext db, CancellationToken ct)
    {
        if (_cache is { Count: > 0 } cached) return cached;
        await Gate.WaitAsync(ct);
        try
        {
            if (_cache is { Count: > 0 } again) return again;
            var rows = await db.Incidents.AsNoTracking()
                .Where(i => i.Source == "EXCEL" && i.StrategyCodes != null)
                .Select(i => new Incident { StrategyCodes = i.StrategyCodes, Outcome = i.Outcome })
                .ToListAsync(ct);
            var stats = ChildFacts.StrategyStats(rows);
            if (stats.Count > 0) _cache = stats;
            return stats;
        }
        finally
        {
            Gate.Release();
        }
    }

    /// <summary>0..1 when tried at least <see cref="MinTried"/> times, else null.</summary>
    public static double? Rate(Dictionary<string, ChildFacts.StrategyStat> stats, string code) =>
        stats.TryGetValue(code, out var s) && s.Tried >= MinTried ? s.Rate : null;
}
