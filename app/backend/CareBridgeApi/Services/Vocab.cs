using System.Text.Json;
using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Services;

/// <summary>One vocabulary entry: Excel code + its generated plain-language wording (vocab-fr.json).</summary>
public sealed record VocabEntry
{
    public string Family { get; init; } = string.Empty;
    public string Code { get; init; } = string.Empty;
    /// <summary>Expert label: Excel `libelle` (or vocab `label` for families outside the `codes` sheet).</summary>
    public string Label { get; init; } = string.Empty;
    /// <summary>Novice label.</summary>
    public string Simple { get; init; } = string.Empty;
    public string? Short { get; init; }
    public string? Icon { get; init; }
    public string? Tone { get; init; }
    public string? Action { get; init; }
    public string? Say { get; init; }
    public string? Polarity { get; init; }
    public IReadOnlyList<string> Tags { get; init; } = Array.Empty<string>();
    public string? Topic { get; init; }
    public bool PlanB { get; init; }
    public bool SelfHarm { get; init; }
    public bool ExpertOnly { get; init; }
    /// <summary>True when the code exists in the Excel `codes` table.</summary>
    public bool InCodesTable { get; init; }
}

/// <summary>
/// Process-wide vocabulary cache: <c>Seed/generated/vocab-fr.json</c> merged with the <c>Codes</c> table.
/// Built lazily on first use; call <see cref="Invalidate"/> after a reseed.
/// </summary>
public sealed class VocabCatalog
{
    /// <summary>vocab-fr.json families that are not rows of the Excel `codes` sheet.</summary>
    public static readonly string[] VocabOnlyFamilies = { "LIEU", "CRENEAU", "ROLE", "TYPE_EVENEMENT" };

    private readonly ILogger<VocabCatalog> _logger;
    private readonly object _lock = new();
    private Snapshot? _snapshot;

    public VocabCatalog(ILogger<VocabCatalog> logger) => _logger = logger;

    public sealed class Snapshot
    {
        /// <summary>family → code → entry</summary>
        public Dictionary<string, Dictionary<string, VocabEntry>> ByFamily { get; } = new(StringComparer.OrdinalIgnoreCase);
        /// <summary>code → entry (Excel `codes` families win over vocab-only ones)</summary>
        public Dictionary<string, VocabEntry> ByCode { get; } = new(StringComparer.OrdinalIgnoreCase);
        public List<ForumTopicDto> ForumTopics { get; } = new();
    }

    public void Invalidate()
    {
        lock (_lock) _snapshot = null;
    }

    public Snapshot Get(CareBridgeDbContext db)
    {
        var snap = _snapshot;
        if (snap is not null) return snap;
        lock (_lock)
        {
            return _snapshot ??= Build(db);
        }
    }

    private Snapshot Build(CareBridgeDbContext db)
    {
        var snap = new Snapshot();
        var raw = LoadVocabFile(out var topics);
        snap.ForumTopics.AddRange(topics);

        var codes = db.Codes.AsNoTracking().ToList();
        foreach (var c in codes)
        {
            raw.TryGetValue(c.Family, out var fam);
            RawEntry? v = null;
            fam?.TryGetValue(c.Code, out v);
            var simple = c.LabelSimple ?? v?.Simple ?? c.Label;
            Add(snap, new VocabEntry
            {
                Family = c.Family,
                Code = c.Code,
                Label = c.Label,
                Simple = simple,
                Short = c.Short ?? v?.Short,
                Icon = c.Icon ?? v?.Icon,
                Tone = c.Tone ?? v?.Tone,
                Action = c.Action ?? v?.Action,
                Say = c.Say ?? v?.Say,
                Polarity = c.Polarity ?? v?.Polarity,
                Tags = !string.IsNullOrWhiteSpace(c.Tags) ? PersonaContext.SplitCodes(c.Tags) : (v?.Tags ?? new List<string>()),
                Topic = c.Topic ?? v?.Topic,
                PlanB = c.PlanB || (v?.PlanB ?? false),
                SelfHarm = c.SelfHarm || (v?.SelfHarm ?? false),
                ExpertOnly = c.ExpertOnly || (v?.ExpertOnly ?? false),
                InCodesTable = true,
            });
        }

        // Families of vocab-fr.json that are not in the Excel `codes` sheet (places, slots, roles, event types),
        // plus any vocab entry whose code is missing from the table (e.g. before seeding: GRAVITE "0".."3").
        foreach (var (family, entries) in raw)
        {
            foreach (var (code, v) in entries)
            {
                if (snap.ByFamily.TryGetValue(family, out var existing) && existing.ContainsKey(code)) continue;
                Add(snap, new VocabEntry
                {
                    Family = family,
                    Code = code,
                    Label = v.Label ?? v.Simple ?? code,
                    Simple = v.Simple ?? v.Label ?? code,
                    Short = v.Short,
                    Icon = v.Icon,
                    Tone = v.Tone,
                    Action = v.Action,
                    Say = v.Say,
                    Polarity = v.Polarity,
                    Tags = v.Tags,
                    Topic = v.Topic,
                    PlanB = v.PlanB,
                    SelfHarm = v.SelfHarm,
                    ExpertOnly = v.ExpertOnly,
                    InCodesTable = false,
                });
            }
        }

        // Expert labels of places and slots come from the Excel (`lieux.libelle`, `rythme_hebdomadaire.libelle`).
        foreach (var p in db.Places.AsNoTracking().ToList())
        {
            var v = snap.ByFamily.TryGetValue("LIEU", out var lieux) && lieux.TryGetValue(p.PlaceId, out var e) ? e : null;
            Add(snap, new VocabEntry
            {
                Family = "LIEU",
                Code = p.PlaceId,
                Label = p.Label,
                Simple = p.LabelSimple ?? v?.Simple ?? p.Label,
                Icon = p.Icon ?? v?.Icon,
                Tone = v?.Tone,
            });
        }
        var slotLabels = db.WeeklyRhythm.AsNoTracking()
            .Where(r => r.Label != null)
            .Select(r => new { r.Slot, r.Label })
            .ToList()
            .GroupBy(r => r.Slot)
            .Select(g => new { Slot = g.Key, Label = g.GroupBy(x => x.Label).OrderByDescending(x => x.Count()).First().Key! });
        foreach (var s in slotLabels)
        {
            var v = snap.ByFamily.TryGetValue("CRENEAU", out var slots) && slots.TryGetValue(s.Slot, out var e) ? e : null;
            Add(snap, (v ?? new VocabEntry { Family = "CRENEAU", Code = s.Slot, Simple = s.Label }) with { Label = s.Label });
        }

        _logger.LogInformation("Vocab: {Codes} codes from the table, {Families} families", codes.Count, snap.ByFamily.Count);
        return snap;
    }

    private static void Add(Snapshot snap, VocabEntry e)
    {
        // Every label of a code shown to a user comes from here: typographic apostrophes once.
        e = e with
        {
            Label = FrenchText.Apostrophes(e.Label),
            Simple = FrenchText.Apostrophes(e.Simple),
            Short = FrenchText.ApostrophesOrNull(e.Short),
            Action = FrenchText.ApostrophesOrNull(e.Action),
            Say = FrenchText.ApostrophesOrNull(e.Say),
        };
        if (!snap.ByFamily.TryGetValue(e.Family, out var fam))
            snap.ByFamily[e.Family] = fam = new Dictionary<string, VocabEntry>(StringComparer.OrdinalIgnoreCase);
        fam[e.Code] = e;
        if (!snap.ByCode.TryGetValue(e.Code, out var prev) || (!prev.InCodesTable && e.InCodesTable))
            snap.ByCode[e.Code] = e;
    }

    private sealed class RawEntry
    {
        public string? Label { get; set; }
        public string? Simple { get; set; }
        public string? Short { get; set; }
        public string? Icon { get; set; }
        public string? Tone { get; set; }
        public string? Action { get; set; }
        public string? Say { get; set; }
        public string? Polarity { get; set; }
        public List<string> Tags { get; set; } = new();
        public string? Topic { get; set; }
        public bool PlanB { get; set; }
        public bool SelfHarm { get; set; }
        public bool ExpertOnly { get; set; }
    }

    private static readonly JsonSerializerOptions ReadOptions = new() { PropertyNameCaseInsensitive = true };

    private Dictionary<string, Dictionary<string, RawEntry>> LoadVocabFile(out List<ForumTopicDto> topics)
    {
        topics = new List<ForumTopicDto>();
        var result = new Dictionary<string, Dictionary<string, RawEntry>>(StringComparer.OrdinalIgnoreCase);
        var path = SeedFiles.Generated("vocab-fr.json");
        if (!File.Exists(path))
        {
            _logger.LogWarning("Vocab: {Path} not found, plain-language labels unavailable", path);
            return result;
        }

        using var doc = JsonDocument.Parse(File.ReadAllText(path));
        foreach (var prop in doc.RootElement.EnumerateObject())
        {
            if (prop.Name == "FORUM_TOPICS" && prop.Value.ValueKind == JsonValueKind.Array)
            {
                topics.AddRange(prop.Value.Deserialize<List<ForumTopicDto>>(ReadOptions) ?? new());
                continue;
            }
            if (prop.Value.ValueKind != JsonValueKind.Object) continue;
            var fam = new Dictionary<string, RawEntry>(StringComparer.OrdinalIgnoreCase);
            foreach (var entry in prop.Value.EnumerateObject())
            {
                if (entry.Value.ValueKind != JsonValueKind.Object) continue;
                var raw = entry.Value.Deserialize<RawEntry>(ReadOptions);
                if (raw is not null) fam[entry.Name] = raw;
            }
            if (fam.Count > 0) result[prop.Name] = fam;
        }
        return result;
    }
}

/// <summary>
/// Request-scoped vocabulary: resolves code labels to the caller's level (novice → simple, expert → Excel label)
/// following the persona's <c>trainingLevel</c> (spec §4.9). Every label of a code shown to a user goes through here.
/// </summary>
public sealed class Vocab
{
    private readonly VocabCatalog _catalog;
    private readonly CareBridgeDbContext _db;
    private readonly PersonaContext _persona;
    private VocabCatalog.Snapshot? _snap;

    public Vocab(VocabCatalog catalog, CareBridgeDbContext db, PersonaContext persona)
    {
        _catalog = catalog;
        _db = db;
        _persona = persona;
    }

    private VocabCatalog.Snapshot Snap => _snap ??= _catalog.Get(_db);

    /// <summary>novice | expert (from the persona; novice when anonymous).</summary>
    public string TrainingLevel => _persona.TrainingLevel;
    public bool IsExpert => _persona.IsExpert;

    public IReadOnlyList<ForumTopicDto> ForumTopics => Snap.ForumTopics;
    public IReadOnlyDictionary<string, Dictionary<string, VocabEntry>> Families => Snap.ByFamily;

    public VocabEntry? Find(string? code, string? family = null)
    {
        if (string.IsNullOrWhiteSpace(code)) return null;
        if (family is not null)
            return Snap.ByFamily.TryGetValue(family, out var fam) && fam.TryGetValue(code, out var e) ? e : null;
        return Snap.ByCode.TryGetValue(code, out var any) ? any : null;
    }

    public IReadOnlyList<VocabEntry> Family(string family) =>
        Snap.ByFamily.TryGetValue(family, out var fam) ? fam.Values.ToList() : Array.Empty<VocabEntry>();

    /// <summary>Label in the caller's vocabulary; falls back to the raw code.</summary>
    public string Label(string? code, string? family = null)
    {
        var e = Find(code, family);
        if (e is null) return code ?? string.Empty;
        return IsExpert ? e.Label : e.Simple;
    }

    public CodeDto Code(string code, string? family = null)
    {
        var e = Find(code, family);
        return new CodeDto
        {
            Code = code,
            Label = e is null ? code : (IsExpert ? e.Label : e.Simple),
            Icon = e?.Icon,
        };
    }

    /// <summary>Resolves a ';'-joined Excel code list ("PRE_A;PRE_B") or null.</summary>
    public List<CodeDto> Codes(string? joined, string? family = null) =>
        PersonaContext.SplitCodes(joined).Select(c => Code(c, family)).ToList();

    public List<CodeDto> Codes(IEnumerable<string> codes, string? family = null) =>
        codes.Select(c => Code(c, family)).ToList();

    public CodeFullDto Full(VocabEntry e) => new()
    {
        Code = e.Code,
        Family = e.Family,
        Label = e.Label,
        Simple = e.Simple,
        Icon = e.Icon,
        Tone = e.Tone,
        Action = e.Action,
        Say = e.Say,
        Polarity = e.Polarity,
        Short = e.Short,
        Tags = e.Tags.Count > 0 ? e.Tags.ToList() : null,
        Topic = e.Topic,
        PlanB = e.PlanB ? true : null,
    };

    /// <summary>Place (L01…) as a code: expert = Excel `lieux.libelle`, novice = vocab LIEU simple.</summary>
    public CodeDto Place(string placeId) => Code(placeId, "LIEU");

    /// <summary>Slot (S1…S9) as a code: novice = vocab CRENEAU simple.</summary>
    public CodeDto Slot(string slot) => Code(slot, "CRENEAU");

    /// <summary>Staff role label (ES → "Éducateur·rice spécialisé·e" / "Éducateur·rice").</summary>
    public string Role(string? role) => Label(role, "ROLE");

    /// <summary>
    /// A staff member's role in the gender of the Excel <c>equipe.genre</c> (F | M): « Éducatrice spécialisée »
    /// for Valérie rather than « Éducateur·rice spécialisé·e ». Unknown gender or role: the inclusive label.
    /// </summary>
    public string Role(string? role, string? gender)
    {
        if (role is null || !GenderedRoles.TryGetValue(role, out var forms)) return Role(role);
        var g = gender?.Trim().ToUpperInvariant();
        if (g == "F") return IsExpert ? forms.LabelF : forms.SimpleF;
        if (g == "M") return IsExpert ? forms.LabelM : forms.SimpleM;
        return Role(role);
    }

    /// <summary>Explicit masculine / feminine wording of the vocab ROLE family (expert label, then novice).</summary>
    private static readonly Dictionary<string, (string LabelF, string LabelM, string SimpleF, string SimpleM)> GenderedRoles =
        new(StringComparer.OrdinalIgnoreCase)
        {
            ["ES"] = ("Éducatrice spécialisée", "Éducateur spécialisé", "Éducatrice", "Éducateur"),
            ["ME"] = ("Monitrice-éducatrice", "Moniteur-éducateur", "Éducatrice", "Éducateur"),
            ["AES"] = ("Accompagnante éducative et sociale", "Accompagnant éducatif et social", "Accompagnante", "Accompagnant"),
            ["ENS"] = ("Enseignante spécialisée", "Enseignant spécialisé", "Enseignante", "Enseignant"),
            ["VEILLEUR"] = ("Veilleuse de nuit", "Veilleur de nuit", "Veilleuse de nuit", "Veilleur de nuit"),
            ["CHEF_SERVICE"] = ("Cheffe de service", "Chef de service", "Responsable", "Responsable"),
            ["PSY"] = ("Psychologue", "Psychologue", "Psychologue", "Psychologue"),
            ["INF"] = ("Infirmière", "Infirmier", "Infirmière", "Infirmier"),
        };

    public void Invalidate()
    {
        _catalog.Invalidate();
        _snap = null;
    }
}

/// <summary>French pronouns from Excel `sexe` (vocab GENDER_NOTE): never show "il/elle".</summary>
public sealed record Pronouns(string Subject, string Stressed, string Object, string AgreementE)
{
    public static readonly Pronouns Masculine = new("il", "lui", "le", "");
    public static readonly Pronouns Feminine = new("elle", "elle", "la", "e");

    public static Pronouns For(string? sex) =>
        string.Equals(sex, "F", StringComparison.OrdinalIgnoreCase) ? Feminine : Masculine;

    /// <summary>"enfant" under 12, "jeune" from 12 (spec V24).</summary>
    public static string ChildNoun(int? age) => age is >= 12 ? "jeune" : "enfant";
}
