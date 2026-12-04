using System.Text.Json;
using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Services;

/// <summary>"Ça monte" ranking, Plan B, generic guidance by age band, observations (spec §4.6, §4.10). Owner: task B3.</summary>
public interface IGuidanceService
{
    /// <summary><paramref name="level"/> 1..3; <paramref name="signs"/> PRE_* codes. Null when the child does not exist.</summary>
    Task<GuidanceDto?> GetGuidanceAsync(string childId, int level, IReadOnlyList<string> signs, string? placeId, CancellationToken ct = default);

    /// <summary><paramref name="ageBand"/>: 6-10 | 11-14 | 15-18.</summary>
    Task<GuidanceDto> GetGenericAsync(string ageBand, int level, CancellationToken ct = default);

    /// <summary>Stores a "Ça aide / Pas d'effet" tap in the colleague's CurrentObservations.</summary>
    Task RecordObservationAsync(string childId, ObservationCreateRequest request, CancellationToken ct = default);

    /// <summary>
    /// The best-ranked action for this child (same engine as "Ça monte", no signs given), optionally restricted to
    /// actions carrying a context <paramref name="tag"/> (vocab-fr.json tags: predictability, relay, sensory, presence…).
    /// Falls back to the overall best action when no candidate carries the tag. Null when the child does not exist.
    /// Used by the tip builder (§4.6 "Tips") and the crisis flow.
    /// </summary>
    Task<ActionDto?> GetTopActionAsync(string childId, string? tag = null, CancellationToken ct = default);
}

public class GuidanceService : IGuidanceService
{
    public const string FamilyStrategy = "DESESCALADE";
    public const string FamilyContainment = "CONTENANCE";
    public const string FamilySign = "SIGNE_PRECURSEUR";
    public const string OutcomeCalmed = "DESESCALADE_REUSSIE";
    public const string TriggerUnknown = "NON_IDENTIFIE";
    public const string SelfHarmType = "VIO_SOI";

    /// <summary>Plan B order (spec §4.6). Only codes flagged <c>planB</c> in vocab-fr.json are ever shown.</summary>
    private static readonly string[] PlanBOrder =
    {
        "CON_PAROLE_APAISANTE", "CON_EVACUATION_GROUPE", "CON_APPEL_RENFORT",
        "CON_RETRAIT_SALLE_APAISEMENT", "CON_PRESENCE_CONTINUE", "CON_INFIRMERIE_SOINS",
    };

    private static readonly List<EmergencyNumberDto> EmergencyNumbers = new()
    {
        new() { Number = "15", Label = "SAMU · urgence médicale" },
        new() { Number = "17", Label = "Police ou gendarmerie" },
        new() { Number = "112", Label = "Numéro d’urgence européen" },
    };

    private const int MinGlobalSample = 5;

    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;

    public GuidanceService(CareBridgeDbContext db, IClock clock, Vocab vocab, PersonaContext persona)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _persona = persona;
    }

    // ------------------------------------------------------------------
    // Data loading
    // ------------------------------------------------------------------

    /// <summary>The incident columns the engine needs.</summary>
    internal sealed record EpisodeRow(
        string ChildId, string Source, string? PlaceId, string? Slot, string? TriggerCode, string? SignCodes,
        string? StrategyCodes, string? ContainmentCodes, string? Outcome, string? ViolenceType, DateTime Date)
    {
        public bool Calmed => Outcome == OutcomeCalmed;
        public List<string> Strategies => PersonaContext.SplitCodes(StrategyCodes);
        public List<string> Containments => PersonaContext.SplitCodes(ContainmentCodes);
        public List<string> Signs => PersonaContext.SplitCodes(SignCodes);
    }

    /// <summary>Tried / helped counts of one code.</summary>
    internal sealed class Tally
    {
        public int Tried;
        public int Helped;
        public double? Rate => Tried == 0 ? null : (double)Helped / Tried;
    }

    private sealed class ChildContext
    {
        public required ChildProfile Child { get; init; }
        public required List<EpisodeRow> Episodes { get; init; }
        public string? ReferentName { get; init; }
        public required HashSet<string> FileHelps { get; init; }
        public required HashSet<string> FileAvoid { get; init; }
        public required List<string> FileSigns { get; init; }
        public required Dictionary<string, Tally> ChildStrategies { get; init; }
        public string FirstName => Child.FirstName;
        public string? Sex => Child.Sex;
    }

    private IQueryable<EpisodeRow> EpisodeRows(IQueryable<Incident> q) =>
        q.Select(i => new EpisodeRow(i.ChildId, i.Source, i.PlaceId, i.Slot, i.TriggerCode, i.SignCodes,
            i.StrategyCodes, i.ContainmentCodes, i.Outcome, i.ViolenceType, i.IncidentDate));

    private async Task<ChildContext?> LoadChildAsync(string childId, CancellationToken ct)
    {
        var child = await _db.ChildProfiles.AsNoTracking().FirstOrDefaultAsync(c => c.ChildId == childId, ct);
        if (child is null) return null;

        // Counts use every source: Excel, live app episodes and family episodes (§4.6).
        var episodes = await EpisodeRows(_db.Incidents.AsNoTracking().Where(i => i.ChildId == childId)).ToListAsync(ct);
        var referentName = child.ReferentId is null
            ? null
            : await _db.StaffMembers.AsNoTracking().Where(s => s.StaffId == child.ReferentId)
                .Select(s => s.FirstName).FirstOrDefaultAsync(ct);

        return new ChildContext
        {
            Child = child,
            Episodes = episodes,
            ReferentName = referentName,
            FileHelps = PersonaContext.SplitCodes(child.KnownHelpCodes).ToHashSet(StringComparer.OrdinalIgnoreCase),
            FileAvoid = PersonaContext.SplitCodes(child.KnownAvoidCodes).ToHashSet(StringComparer.OrdinalIgnoreCase),
            FileSigns = PersonaContext.SplitCodes(child.KnownSignCodes),
            ChildStrategies = CountStrategies(episodes),
        };
    }

    /// <summary>A strategy "helped" in an episode when the episode ended DESESCALADE_REUSSIE (§4.6).</summary>
    internal static Dictionary<string, Tally> CountStrategies(IEnumerable<EpisodeRow> episodes)
    {
        var result = new Dictionary<string, Tally>(StringComparer.OrdinalIgnoreCase);
        foreach (var e in episodes)
        {
            foreach (var code in e.Strategies.Distinct())
            {
                if (!result.TryGetValue(code, out var t)) result[code] = t = new Tally();
                t.Tried++;
                if (e.Calmed) t.Helped++;
            }
        }
        return result;
    }

    /// <summary>Establishment-wide ("au DITEP") strategy statistics: the Excel journal only.</summary>
    private async Task<Dictionary<string, Tally>> GlobalStrategiesAsync(CancellationToken ct) =>
        CountStrategies(await EpisodeRows(_db.Incidents.AsNoTracking().Where(i => i.Source == "EXCEL")).ToListAsync(ct));

    // ------------------------------------------------------------------
    // Ranking (§4.6)
    // ------------------------------------------------------------------

    private sealed record Scored(VocabEntry Entry, double Score, Tally Child, Tally Global, bool InFile, IReadOnlyList<string> MatchedTags);

    private sealed record AvoidItem(VocabEntry Entry, Tally Child, Tally Global, string Reason);

    private static Tally Get(Dictionary<string, Tally> d, string code) => d.TryGetValue(code, out var t) ? t : new Tally();

    private static double? GlobalRate(Tally g) => g.Tried >= MinGlobalSample ? g.Rate : null;

    /// <summary>
    /// avoid = file "à éviter" ∪ codes tried ≥ 2 times with this child without helping, then filled up to 3 with
    /// polarity "avoid" codes (first those the child already reacted badly to, then the lowest global rate).
    /// candidates = DESESCALADE "do" codes (and the child's file "efficaces"), minus everything in avoid.
    /// score = 3·[in file] + 2·(helped+1)/(tried+2) if tried ≥ 1 + 1·globalRate (n ≥ 5) + 1·[tag matches context].
    /// </summary>
    private (List<Scored> Steps, List<AvoidItem> Avoid) Rank(ChildContext ctx, Dictionary<string, Tally> global, ISet<string> contextTags)
    {
        var strategies = _vocab.Family(FamilyStrategy);

        var avoid = new List<AvoidItem>();
        var avoidCodes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        void AddAvoid(VocabEntry e, string reason)
        {
            if (avoidCodes.Add(e.Code)) avoid.Add(new AvoidItem(e, Get(ctx.ChildStrategies, e.Code), Get(global, e.Code), reason));
        }

        foreach (var e in strategies.Where(e => ctx.FileAvoid.Contains(e.Code)))
            AddAvoid(e, "file");
        foreach (var e in strategies.Where(e => Get(ctx.ChildStrategies, e.Code) is { Tried: >= 2, Helped: 0 }))
            AddAvoid(e, "child");

        var fillers = strategies.Where(e => e.Polarity == "avoid" && !avoidCodes.Contains(e.Code) && !ctx.FileHelps.Contains(e.Code));
        foreach (var e in fillers
                     .Where(e => Get(ctx.ChildStrategies, e.Code) is { Tried: >= 1, Helped: 0 })
                     .OrderByDescending(e => Get(ctx.ChildStrategies, e.Code).Tried))
        {
            if (avoid.Count >= 3) break;
            AddAvoid(e, "child");
        }
        foreach (var e in fillers
                     .Where(e => !avoidCodes.Contains(e.Code))
                     .OrderBy(e => GlobalRate(Get(global, e.Code)) ?? 1.0)
                     .ThenBy(e => e.Code, StringComparer.Ordinal))
        {
            if (avoid.Count >= 3) break;
            AddAvoid(e, "general");
        }

        var steps = strategies
            .Where(e => (e.Polarity == "do" || ctx.FileHelps.Contains(e.Code)) && !avoidCodes.Contains(e.Code))
            .Select(e => Score(e, Get(ctx.ChildStrategies, e.Code), Get(global, e.Code), ctx.FileHelps.Contains(e.Code), contextTags))
            .OrderByDescending(s => s.Score)
            .ThenByDescending(s => s.Child.Helped)
            .ThenByDescending(s => GlobalRate(s.Global) ?? 0)
            .ThenBy(s => s.Entry.Code, StringComparer.Ordinal)
            .ToList();

        return (steps, avoid);
    }

    private static Scored Score(VocabEntry e, Tally child, Tally global, bool inFile, ISet<string> contextTags)
    {
        var matched = e.Tags.Where(contextTags.Contains).ToList();
        var score = (inFile ? 3.0 : 0.0)
                    + (child.Tried >= 1 ? 2.0 * (child.Helped + 1) / (child.Tried + 2) : 0.0)
                    + (GlobalRate(global) ?? 0.0)
                    + (matched.Count > 0 ? 1.0 : 0.0);
        return new Scored(e, score, child, global, inFile, matched);
    }

    /// <summary>
    /// Context tags (§4.6): sign PRE_MAINS_OREILLES or trigger DEC_BRUIT_SENSORIEL → sensory; event
    /// ABSENCE_REFERENT_EDUCATIF or top trigger DEC_CHANGEMENT_REFERENT → relay, predictability; slot S8 →
    /// predictability; sign PRE_MUTISME_REPLI → presence, distance.
    /// </summary>
    private async Task<HashSet<string>> ContextTagsAsync(ChildContext ctx, IReadOnlyCollection<string> signs, string? placeId, CancellationToken ct)
    {
        var tags = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (signs.Contains("PRE_MAINS_OREILLES", StringComparer.OrdinalIgnoreCase)) tags.Add("sensory");
        if (signs.Contains("PRE_MUTISME_REPLI", StringComparer.OrdinalIgnoreCase)) { tags.Add("presence"); tags.Add("distance"); }

        var triggers = new List<string?> { TopTrigger(ctx.Episodes) };
        if (!string.IsNullOrWhiteSpace(placeId)) triggers.Add(TopTrigger(ctx.Episodes.Where(e => e.PlaceId == placeId)));
        foreach (var trigger in triggers)
        {
            if (trigger == "DEC_BRUIT_SENSORIEL") tags.Add("sensory");
            if (trigger == "DEC_CHANGEMENT_REFERENT") { tags.Add("relay"); tags.Add("predictability"); }
        }

        if (await CurrentSlotAsync(ct) == "S8") tags.Add("predictability");

        var today = _clock.Today;
        var yesterday = today.AddDays(-1);
        var unitId = ctx.Child.UnitId;
        var referentAbsent = await _db.LifeEvents.AsNoTracking()
            .AnyAsync(ev => ev.Type == "ABSENCE_REFERENT_EDUCATIF" && ev.Date >= yesterday && ev.Date <= today
                            && (ev.ChildId == ctx.Child.ChildId || (ev.ChildId == null && ev.UnitId == unitId)), ct);
        if (referentAbsent) { tags.Add("relay"); tags.Add("predictability"); }
        return tags;
    }

    /// <summary>Most frequent identified trigger (NON_IDENTIFIE ignored).</summary>
    internal static string? TopTrigger(IEnumerable<EpisodeRow> episodes) =>
        episodes.Select(e => e.TriggerCode)
            .Where(t => !string.IsNullOrWhiteSpace(t) && t != TriggerUnknown)
            .GroupBy(t => t!)
            .OrderByDescending(g => g.Count()).ThenBy(g => g.Key, StringComparer.Ordinal)
            .Select(g => g.Key)
            .FirstOrDefault();

    /// <summary>Slot of the demo clock's time of day, from the Excel timetable.</summary>
    private async Task<string?> CurrentSlotAsync(CancellationToken ct)
    {
        var now = TimeOnly.FromDateTime(_clock.Now);
        var slots = await _db.WeeklyRhythm.AsNoTracking()
            .Where(r => r.Start != null && r.End != null)
            .Select(r => new { r.Slot, r.Start, r.End })
            .Distinct()
            .ToListAsync(ct);
        foreach (var s in slots.OrderBy(s => s.Slot))
        {
            var start = s.Start!.Value;
            var end = s.End!.Value;
            var inside = start <= end ? now >= start && now < end : now >= start || now < end;
            if (inside) return s.Slot;
        }
        return null;
    }

    // ------------------------------------------------------------------
    // DTO building
    // ------------------------------------------------------------------

    private bool Expert => _vocab.IsExpert;

    private string CountText(int helped, int tried) => Expert ? $"{helped}/{tried}" : $"{helped} fois sur {tried}";

    private ActionDto StepDto(Scored s, ChildContext ctx)
    {
        var e = s.Entry;
        var why = new List<string>();
        if (Expert)
        {
            if (s.Child.Tried > 0)
                why.Add($"{ctx.FirstName} {s.Child.Helped}/{s.Child.Tried} · {FrenchText.Percent((double)s.Child.Helped / s.Child.Tried)} · n = {s.Child.Tried}");
            if (s.InFile) why.Add("plan de crise (stratégie efficace connue)");
            if (GlobalRate(s.Global) is double g) why.Add($"DITEP {FrenchText.Percent(g)} ({s.Global.Helped}/{s.Global.Tried})");
            if (s.MatchedTags.Count > 0) why.Add($"contexte{FrenchText.Nbsp}: " + string.Join(", ", s.MatchedTags.Select(TagLabel)));
        }
        else
        {
            if (s.Child.Helped > 0) why.Add($"A aidé {ctx.FirstName} {CountText(s.Child.Helped, s.Child.Tried)}");
            if (s.InFile) why.Add(why.Count == 0 ? "Noté dans son plan de crise" : "noté dans son plan de crise");
            if (why.Count == 0 && GlobalRate(s.Global) is double g)
                why.Add($"Aide dans {FrenchText.Percent(g)} des situations au DITEP ({s.Global.Helped} sur {s.Global.Tried})");
            if (why.Count == 0 && s.Child.Tried > 0)
                why.Add($"Essayé {s.Child.Tried} fois avec {ctx.FirstName}, sans effet net pour l’instant");
            if (why.Count == 0) why.Add("Un geste simple qui fait souvent baisser la tension");
        }

        return new ActionDto
        {
            Code = e.Code,
            Label = FrenchText.ForSex(_vocab.Label(e.Code, FamilyStrategy), ctx.Sex),
            Action = FrenchText.ForSex(e.Action ?? e.Simple, ctx.Sex),
            Say = e.Say is null ? null : FrenchText.ForSex(FrenchText.FillSay(e.Say, ctx.FirstName, ctx.ReferentName), ctx.Sex),
            Icon = e.Icon ?? "hand-heart",
            Why = string.Join(" · ", why),
            Evidence = new ActionEvidenceDto { ChildHelped = s.Child.Helped, ChildTried = s.Child.Tried, GlobalRate = GlobalRate(s.Global) },
            Source = s.Child.Helped > 0 ? "child" : s.InFile ? "file" : "general",
        };
    }

    /// <summary>Expert wording of the vocab-fr.json context tags.</summary>
    private static string TagLabel(string tag) => tag switch
    {
        "predictability" => "prévisibilité",
        "relay" => "relais",
        "presence" => "présence",
        "distance" => "distance",
        "sensory" => "sensoriel",
        "space" => "espace",
        _ => tag,
    };

    private ActionDto AvoidDto(AvoidItem a, string? firstName, string? sex)
    {
        var e = a.Entry;
        var why = new List<string>();
        var name = firstName ?? "lui";
        if (a.Reason == "file")
            why.Add(Expert ? "plan de crise (stratégie à éviter)" : $"Noté {FrenchText.Quote("à éviter")} dans son plan de crise");
        if (a.Child.Tried > 0 && a.Child.Helped == 0)
            why.Add(Expert
                ? $"{name} 0/{a.Child.Tried}"
                : (why.Count == 0 ? "N’a pas aidé " : "n’a pas aidé ") + $"{name} ({CountText(0, a.Child.Tried)})");
        if (why.Count == 0 && GlobalRate(a.Global) is double g)
            why.Add(Expert
                ? $"DITEP {FrenchText.Percent(g)} ({a.Global.Helped}/{a.Global.Tried})"
                : $"Aide rarement au DITEP{FrenchText.Nbsp}: {FrenchText.Percent(g)} ({a.Global.Helped} sur {a.Global.Tried})");
        if (why.Count == 0) why.Add("Fait souvent monter la tension");

        var action = e.Polarity == "avoid" && e.Action is not null
            ? e.Action
            : $"Évitez pour l’instant{FrenchText.Nbsp}: {FrenchText.LowerFirst(e.Simple)}.";
        return new ActionDto
        {
            Code = e.Code,
            Label = FrenchText.ForSex(_vocab.Label(e.Code, FamilyStrategy), sex),
            Action = FrenchText.ForSex(action, sex),
            Icon = e.Icon ?? "circle-slash",
            Why = string.Join(" · ", why),
            Evidence = new ActionEvidenceDto { ChildHelped = a.Child.Helped, ChildTried = a.Child.Tried, GlobalRate = GlobalRate(a.Global) },
            Source = a.Reason,
        };
    }

    /// <summary>
    /// Plan B: CONTENANCE codes flagged <c>planB</c> in vocab-fr.json, in the §4.6 order. Physical containment and
    /// medication are never planB, so they never appear as instructions. Evidence: usage count only.
    /// </summary>
    private async Task<List<ActionDto>> PlanBAsync(string? childId, string? firstName, string? sex, CancellationToken ct)
    {
        var codes = _vocab.Family(FamilyContainment).Where(e => e.PlanB && !e.ExpertOnly && e.Action is not null).ToList();
        var ordered = codes
            .OrderBy(e => Array.IndexOf(PlanBOrder, e.Code) switch { < 0 => int.MaxValue, var i => i })
            .ThenBy(e => e.Code, StringComparer.Ordinal)
            .ToList();

        var rows = await _db.Incidents.AsNoTracking()
            .Where(i => i.ContainmentCodes != null && (i.Source == "EXCEL" || i.ChildId == childId))
            .Select(i => new { i.ChildId, i.Source, i.ContainmentCodes, i.Outcome })
            .ToListAsync(ct);
        var childUse = new Dictionary<string, Tally>(StringComparer.OrdinalIgnoreCase);
        var globalUse = new Dictionary<string, Tally>(StringComparer.OrdinalIgnoreCase);
        foreach (var r in rows)
        {
            foreach (var code in PersonaContext.SplitCodes(r.ContainmentCodes).Distinct())
            {
                if (r.Source == "EXCEL")
                {
                    if (!globalUse.TryGetValue(code, out var g)) globalUse[code] = g = new Tally();
                    g.Tried++;
                    if (r.Outcome == OutcomeCalmed) g.Helped++;
                }
                if (childId is not null && r.ChildId == childId)
                {
                    if (!childUse.TryGetValue(code, out var c)) childUse[code] = c = new Tally();
                    c.Tried++;
                    if (r.Outcome == OutcomeCalmed) c.Helped++;
                }
            }
        }

        return ordered.Select(e =>
        {
            var child = Get(childUse, e.Code);
            var global = Get(globalUse, e.Code);
            string why;
            if (Expert)
                why = $"DITEP n = {global.Tried}" +(child.Tried > 0 ? $" · {firstName} n = {child.Tried}" : "");
            else if (child.Tried > 0 && firstName is not null)
                why = $"Déjà fait pour {firstName} ({child.Tried} fois)";
            else if (global.Tried > 0)
                why = $"Ce que fait l’équipe du DITEP ({global.Tried} fois dans le journal)";
            else
                why = "Le réflexe de sécurité";
            return new ActionDto
            {
                Code = e.Code,
                Label = FrenchText.ForSex(_vocab.Label(e.Code, FamilyContainment), sex),
                Action = FrenchText.ForSex(e.Action!, sex),
                Icon = e.Icon ?? "shield-check",
                Why = why,
                // Containment measures are safety reflexes, not strategies with a success rate: only the usage
                // count is given (a "0 %" next to "Appelez de l'aide" would be misleading).
                Evidence = new ActionEvidenceDto { ChildTried = child.Tried },
                Source = child.Tried > 0 ? "child" : "general",
            };
        }).ToList();
    }

    private (string Headline, string Reassurance) Headline(int level, string? firstName) => level switch
    {
        3 => ("Sécurité d’abord.", "Mettez les autres à l’abri, appelez de l’aide. Vous n’êtes pas seul·e."),
        2 => (firstName is null ? "Ça monte. On baisse la pression." : $"Ça monte pour {firstName}. On baisse la pression.",
              "Parlez peu, lentement. Une seule chose à la fois."),
        _ => (firstName is null ? "Premiers signes. On agit tôt, en douceur." : $"Premiers signes chez {firstName}. On agit tôt, en douceur.",
              "Vous avez bien fait de regarder. Respirez, vous avez le temps."),
    };

    /// <summary>Signs observed for this child (most frequent first), then file signs, then every other sign.</summary>
    private List<CodeDto> SignChoices(IEnumerable<EpisodeRow> episodes, IEnumerable<string> fileSigns, string? sex)
    {
        var ordered = new List<string>();
        foreach (var code in episodes.SelectMany(e => e.Signs)
                     .GroupBy(c => c).OrderByDescending(g => g.Count()).ThenBy(g => g.Key, StringComparer.Ordinal)
                     .Select(g => g.Key))
            if (!ordered.Contains(code)) ordered.Add(code);
        foreach (var code in fileSigns)
            if (!ordered.Contains(code)) ordered.Add(code);
        foreach (var e in _vocab.Family(FamilySign))
            if (!ordered.Contains(e.Code)) ordered.Add(e.Code);

        return ordered
            .Where(c => _vocab.Find(c, FamilySign) is not null)
            .Select(c =>
            {
                var dto = _vocab.Code(c, FamilySign);
                dto.Label = FrenchText.ForSex(dto.Label, sex);
                return dto;
            })
            .ToList();
    }

    private async Task<List<ContactDto>> WhoToCallAsync(string childId, CancellationToken ct)
    {
        var me = _persona.PersonaId;
        return await _db.CircleContacts.AsNoTracking()
            .Where(c => c.ChildId == childId && (me == null || c.PersonaId == null || c.PersonaId != me))
            .OrderBy(c => c.Order).ThenBy(c => c.Id)
            .Select(c => new ContactDto
            {
                Id = c.Id, Name = c.Name, Relation = c.Relation, Phone = c.Phone,
                NotifyOnCrisis = c.NotifyOnCrisis, CallIfNoFeedback = c.CallIfNoFeedback, Order = c.Order,
            })
            .ToListAsync(ct);
    }

    private string? SelfHarmNote(ChildContext ctx)
    {
        var selfHarm = ctx.Episodes.Where(e => e.ViolenceType == SelfHarmType).OrderBy(e => e.Date).ToList();
        if (selfHarm.Count == 0) return null;
        var p = Pronouns.For(ctx.Sex);
        var last = DateOnly.FromDateTime(selfHarm[^1].Date);
        if (Expert)
            return $"Vigilance auto-agressivité{FrenchText.Nbsp}: {selfHarm.Count} épisode{(selfHarm.Count > 1 ? "s" : "")} VIO_SOI " +
                   $"(dernier le {FrenchText.Date(last)}). Présence continue, objets dangereux hors de portée, prévenir l’infirmerie et le cadre.";
        if (_persona.IsTransport)
            return $"Vigilance{FrenchText.Nbsp}: il peut arriver à {ctx.FirstName} de se faire du mal. " +
                   $"Ne {p.Object} laissez pas seul{p.AgreementE} et appelez de l’aide.";
        return $"Vigilance{FrenchText.Nbsp}: {ctx.FirstName} s’est déjà fait du mal ou en a parlé ({selfHarm.Count} fois). " +
               $"Ne {p.Object} laissez pas seul{p.AgreementE}, éloignez ce qui peut blesser et appelez de l’aide.";
    }

    // ------------------------------------------------------------------
    // Public API
    // ------------------------------------------------------------------

    public async Task<GuidanceDto?> GetGuidanceAsync(string childId, int level, IReadOnlyList<string> signs, string? placeId, CancellationToken ct = default)
    {
        level = Math.Clamp(level, 1, 3);
        var ctx = await LoadChildAsync(childId, ct);
        if (ctx is null) return null;

        var global = await GlobalStrategiesAsync(ct);
        var tags = await ContextTagsAsync(ctx, signs, placeId, ct);
        var (steps, avoid) = Rank(ctx, global, tags);
        if (level == 3) steps = steps.Take(3).ToList();

        var (headline, reassurance) = Headline(level, ctx.FirstName);
        return new GuidanceDto
        {
            Level = level,
            Headline = headline,
            Reassurance = reassurance,
            Steps = steps.Select(s => StepDto(s, ctx)).ToList(),
            Avoid = avoid.Select(a => AvoidDto(a, ctx.FirstName, ctx.Sex)).ToList(),
            PlanB = await PlanBAsync(childId, ctx.FirstName, ctx.Sex, ct),
            Emergency = EmergencyNumbers.Select(n => new EmergencyNumberDto { Number = n.Number, Label = n.Label }).ToList(),
            SelfHarmNote = SelfHarmNote(ctx),
            WhoToCall = await WhoToCallAsync(childId, ct),
            SignChoices = SignChoices(ctx.Episodes, ctx.FileSigns, ctx.Sex),
        };
    }

    public async Task<ActionDto?> GetTopActionAsync(string childId, string? tag = null, CancellationToken ct = default)
    {
        var ctx = await LoadChildAsync(childId, ct);
        if (ctx is null) return null;
        var global = await GlobalStrategiesAsync(ct);
        var tags = await ContextTagsAsync(ctx, Array.Empty<string>(), null, ct);
        var (steps, _) = Rank(ctx, global, tags);
        var best = (tag is null ? null : steps.FirstOrDefault(s => s.Entry.Tags.Contains(tag, StringComparer.OrdinalIgnoreCase)))
                   ?? steps.FirstOrDefault();
        return best is null ? null : StepDto(best, ctx);
    }

    /// <summary>Excel units' age bands (§4.10). Age = Excel age_au_01_09_2025; 19-20 year olds join 15-18.</summary>
    private static (int Min, int Max, string Label)? ParseBand(string? ageBand) => ageBand?.Trim() switch
    {
        "6-10" => (0, 10, "6 à 10 ans"),
        "11-14" => (11, 14, "11 à 14 ans"),
        "15-18" => (15, 99, "15 à 18 ans"),
        _ => null,
    };

    public async Task<GuidanceDto> GetGenericAsync(string ageBand, int level, CancellationToken ct = default)
    {
        level = Math.Clamp(level, 1, 3);
        var band = ParseBand(ageBand);
        var childIds = band is { } b
            ? await _db.ChildProfiles.AsNoTracking()
                .Where(c => c.AgeAtStart != null && c.AgeAtStart >= b.Min && c.AgeAtStart <= b.Max)
                .Select(c => c.ChildId).ToListAsync(ct)
            : null;
        var episodes = await EpisodeRows(_db.Incidents.AsNoTracking()
                .Where(i => i.Source == "EXCEL" && (childIds == null || childIds.Contains(i.ChildId))))
            .ToListAsync(ct);
        var stats = CountStrategies(episodes);
        var bandLabel = band?.Label;

        var strategies = _vocab.Family(FamilyStrategy);
        var steps = strategies
            .Where(e => e.Polarity == "do")
            .Select(e => (Entry: e, Tally: Get(stats, e.Code)))
            .OrderByDescending(x => x.Tally.Tried >= MinGlobalSample)
            .ThenByDescending(x => (x.Tally.Helped + 1.0) / (x.Tally.Tried + 2.0))
            .ThenBy(x => x.Entry.Code, StringComparer.Ordinal)
            .Take(level == 3 ? 3 : int.MaxValue)
            .Select(x => new ActionDto
            {
                Code = x.Entry.Code,
                Label = _vocab.Label(x.Entry.Code, FamilyStrategy),
                Action = x.Entry.Action ?? x.Entry.Simple,
                Say = x.Entry.Say is null ? null : FrenchText.FillSay(x.Entry.Say, null, null),
                Icon = x.Entry.Icon ?? "hand-heart",
                Why = GenericWhy(x.Tally, bandLabel),
                Evidence = new ActionEvidenceDto { GlobalRate = GlobalRate(x.Tally) },
                Source = "general",
            })
            .ToList();

        var avoid = strategies
            .Where(e => e.Polarity == "avoid")
            .Select(e => (Entry: e, Tally: Get(stats, e.Code)))
            .OrderBy(x => GlobalRate(x.Tally) ?? 1.0)
            .ThenBy(x => x.Entry.Code, StringComparer.Ordinal)
            .Take(3)
            .Select(x => AvoidDto(new AvoidItem(x.Entry, new Tally(), x.Tally, "general"), null, null))
            .ToList();
        foreach (var a in avoid)
        {
            a.Evidence = new ActionEvidenceDto { GlobalRate = a.Evidence.GlobalRate };
            var t = Get(stats, a.Code);
            if (GlobalRate(t) is double g)
                a.Why = Expert
                    ? $"{bandLabel ?? "tous âges"} · {t.Helped}/{t.Tried} · {FrenchText.Percent(g)}"
                    : $"N’a aidé que {t.Helped} fois sur {t.Tried}{(bandLabel is null ? "" : " à cet âge")}";
        }

        var (headline, reassurance) = Headline(level, null);
        if (level < 3) headline = $"Un enfant que vous ne connaissez pas{(bandLabel is null ? "" : $" ({bandLabel})")}. " + headline;
        return new GuidanceDto
        {
            Level = level,
            Headline = headline,
            Reassurance = reassurance,
            Steps = steps,
            Avoid = avoid,
            PlanB = await PlanBAsync(null, null, null, ct),
            Emergency = EmergencyNumbers.Select(n => new EmergencyNumberDto { Number = n.Number, Label = n.Label }).ToList(),
            SignChoices = SignChoices(episodes, Array.Empty<string>(), null),
        };
    }

    private string GenericWhy(Tally t, string? bandLabel)
    {
        if (t.Tried == 0) return "Un geste simple qui fait souvent baisser la tension";
        if (Expert)
            return $"{bandLabel ?? "tous âges"} · {t.Helped}/{t.Tried} · {FrenchText.Percent((double)t.Helped / t.Tried)} · n = {t.Tried}";
        var prefix = bandLabel is null ? "Recommandation générale" : "Recommandation générale pour cet âge";
        return $"{prefix} · a aidé {t.Helped} fois sur {t.Tried}";
    }

    public async Task RecordObservationAsync(string childId, ObservationCreateRequest request, CancellationToken ct = default)
    {
        var level = Math.Clamp(request.Level, 1, 3);
        var signs = request.Signs.Where(s => !string.IsNullOrWhiteSpace(s)).Select(s => s.Trim()).Distinct().ToList();
        var levelLabel = level switch { 3 => "Danger", 2 => "Ça monte", _ => "Premiers signes" };
        var sex = await _db.ChildProfiles.AsNoTracking().Where(c => c.ChildId == childId).Select(c => c.Sex).FirstOrDefaultAsync(ct);
        var signLabels = signs.Select(s => FrenchText.ForSex(_vocab.Label(s, FamilySign), sex));
        var state = signs.Count == 0 ? levelLabel : $"{levelLabel} · {string.Join(", ", signLabels)}";
        var place = string.IsNullOrWhiteSpace(request.PlaceId) ? "Lieu non précisé" : _vocab.Label(request.PlaceId, "LIEU");
        var actionLabel = _vocab.Label(request.ActionCode);

        // Machine-readable payload for the journal draft (B4), human-readable fields for the colleague's screens.
        var payload = JsonSerializer.Serialize(new
        {
            kind = "guidance-tap",
            level,
            signs,
            placeId = request.PlaceId,
            actionCode = request.ActionCode,
            actionLabel,
            helped = request.Helped,
            personaId = _persona.PersonaId,
        });

        _db.CurrentObservations.Add(new CurrentObservation
        {
            ChildId = childId,
            ObservedState = Truncate(state, 100),
            EnvironmentContext = Truncate(place, 100),
            IsImmediateDanger = level == 3,
            RecommendedGuidance = payload,
            RecordedAt = _clock.LiveNow,
        });
        await _db.SaveChangesAsync(ct);
    }

    private static string Truncate(string s, int max) => s.Length <= max ? s : s[..(max - 1)] + "…";
}
