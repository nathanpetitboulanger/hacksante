using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace CareBridgeApi.Services;

/// <summary>
/// Small French wording helpers shared by the collecting and forum features (task B4):
/// "réagit quand …" phrases for Excel trigger codes, elision, age bands, slots from a time of day,
/// gendered staff roles, and the first-name guard that keeps children's names out of the forum.
/// </summary>
public static class RelaisPhrases
{
    /// <summary>Narrow no-break space, before ? ! ; : (French typography).</summary>
    public const string Thin = " ";

    /// <summary>No-break space, inside « ».</summary>
    public const string Nbsp = " ";

    /// <summary>« text » (inner « » become “ ”, the French nested quotes).</summary>
    public static string Quote(string s)
    {
        var inner = Regex.Replace(s, @"«\s*", "“");
        inner = Regex.Replace(inner, @"\s*»", "”");
        return "«" + Nbsp + inner + Nbsp + "»";
    }

    /// <summary>
    /// Completes "{prénom} réagit …" for each Excel trigger code (DEC_*), in plain words.
    /// The child's possessive is "son/sa" neutral enough ("sa famille", "son adulte habituel").
    /// </summary>
    private static readonly Dictionary<string, string> ReactsToPhrases = new(StringComparer.OrdinalIgnoreCase)
    {
        ["DEC_FRUSTRATION_SCOLAIRE"] = "quand un exercice est raté devant les autres",
        ["DEC_CONSIGNE_CONTRAINTE"] = "aux consignes vécues comme une contrainte",
        ["DEC_MOQUERIE_PAIRS"] = "aux moqueries des autres enfants",
        ["DEC_TRANSITION"] = "aux changements d’activité ou de lieu",
        ["DEC_CHANGEMENT_PLANNING"] = "aux changements de programme imprévus",
        ["DEC_SEPARATION_FAMILLE"] = "aux séparations avec sa famille",
        ["DEC_RETOUR_WE"] = "aux retours de week-end ou de vacances",
        ["DEC_CHANGEMENT_REFERENT"] = "quand son adulte habituel est absent ou remplacé",
        ["DEC_CONTACT_PHYSIQUE"] = "aux contacts physiques inattendus",
        ["DEC_VOIX_FORTE_ADULTE"] = "quand un adulte hausse le ton",
        ["DEC_SENTIMENT_INJUSTICE"] = "aux situations vécues comme injustes",
        ["DEC_SANCTION_PERCUE_INJUSTE"] = "aux sanctions vécues comme trop dures",
        ["DEC_NOUVELLES_DEFAVORABLES"] = "aux mauvaises nouvelles",
        ["DEC_BRUIT_SENSORIEL"] = "au bruit, au monde ou à la lumière",
        ["DEC_SOIR_COUCHER"] = "au moment du coucher",
        ["DEC_CONFLIT_PAIR"] = "aux disputes avec d’autres enfants",
        ["DEC_REFUS_DEMANDE"] = "quand un adulte lui dit non",
        ["DEC_ATTENTE"] = "quand l’attente est trop longue",
        ["DEC_PRIVATION_OBJET"] = "quand on lui retire un objet",
        ["DEC_ANNIVERSAIRE_EVENEMENT"] = "aux dates qui rappellent un moment douloureux",
        ["DEC_CONTAGION_GROUPE"] = "quand l’agitation d’un autre enfant se propage",
    };

    /// <summary>"quand son adulte habituel est absent ou remplacé"; falls back to "à : {label}".</summary>
    public static string ReactsTo(string code, string fallbackLabel) =>
        ReactsToPhrases.TryGetValue(code, out var p) ? p : $"à ceci : {LowerFirst(fallbackLabel)}";

    /// <summary>"que" + "Axel" → "qu'Axel"; "de" + "Axel" → "d'Axel".</summary>
    public static string Elide(string word, string next)
    {
        if (next.Length > 0 && "aeiouyhâàéèêëîïôöûüAEIOUYHÂÀÉÈÊËÎÏÔÖÛÜ".IndexOf(next[0]) >= 0)
            return word[..^1] + "’" + next;
        return word + " " + next;
    }

    public static string LowerFirst(string s) =>
        string.IsNullOrEmpty(s) ? s : char.ToLower(s[0], CultureInfo.GetCultureInfo("fr-FR")) + s[1..];

    public static string UpperFirst(string s) =>
        string.IsNullOrEmpty(s) ? s : char.ToUpper(s[0], CultureInfo.GetCultureInfo("fr-FR")) + s[1..];

    /// <summary>Unit age bands used by generic guidance and the forum: 6-10 | 11-14 | 15-18.</summary>
    public static string AgeBand(int age) => age <= 10 ? "6-10" : age <= 14 ? "11-14" : "15-18";

    /// <summary>"entre 6 et 10 ans"</summary>
    public static string AgeBandWords(string band)
    {
        var parts = band.Split('-');
        return parts.Length == 2 ? $"entre {parts[0]} et {parts[1]} ans" : band;
    }

    /// <summary>
    /// Excel slot for a time of day. Every unit uses the same hours (rythme_hebdomadaire):
    /// S1 07:00 · S2 08:30 · S3 09:15 · S4 12:00 · S5 13:30 · S6 16:15 · S7 17:30 · S8 21:00 · S9 22:30–07:00.
    /// </summary>
    public static string SlotFor(TimeOnly t)
    {
        var m = t.Hour * 60 + t.Minute;
        if (m < 7 * 60) return "S9";
        if (m < 8 * 60 + 30) return "S1";
        if (m < 9 * 60 + 15) return "S2";
        if (m < 12 * 60) return "S3";
        if (m < 13 * 60 + 30) return "S4";
        if (m < 16 * 60 + 15) return "S5";
        if (m < 17 * 60 + 30) return "S6";
        if (m < 21 * 60) return "S7";
        if (m < 22 * 60 + 30) return "S8";
        return "S9";
    }

    /// <summary>Excel `jour_semaine` value: "lundi" … "dimanche".</summary>
    public static string Weekday(DateOnly d) =>
        CultureInfo.GetCultureInfo("fr-FR").DateTimeFormat.GetDayName(d.DayOfWeek);

    /// <summary>Excel staff role (ES, ME, …) with the staff member's gender (M / F), as people say it.</summary>
    public static string GenderedRole(string? role, string? gender)
    {
        var f = string.Equals(gender, "F", StringComparison.OrdinalIgnoreCase);
        return role?.ToUpperInvariant() switch
        {
            "ES" => f ? "Éducatrice spécialisée" : "Éducateur spécialisé",
            "ME" => f ? "Monitrice-éducatrice" : "Moniteur-éducateur",
            "AES" => f ? "Accompagnante éducative et sociale" : "Accompagnant éducatif et social",
            "ENS" => f ? "Enseignante spécialisée" : "Enseignant spécialisé",
            "VEILLEUR" => f ? "Veilleuse de nuit" : "Veilleur de nuit",
            "CHEF_SERVICE" => f ? "Cheffe de service" : "Chef de service",
            "PSY" => "Psychologue",
            "INF" => f ? "Infirmière" : "Infirmier",
            _ => "Professionnel·le du DITEP",
        };
    }

    /// <summary>Lower-case, accent-free text for searching.</summary>
    public static string Fold(string? s)
    {
        if (string.IsNullOrEmpty(s)) return string.Empty;
        var sb = new StringBuilder(s.Length);
        foreach (var c in s.Normalize(NormalizationForm.FormD))
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark) sb.Append(char.ToLowerInvariant(c));
        }
        return sb.ToString();
    }

    /// <summary>Shortens to about <paramref name="max"/> characters at a word boundary, adding "…".</summary>
    public static string Excerpt(string? text, int max)
    {
        if (string.IsNullOrWhiteSpace(text)) return string.Empty;
        var t = Regex.Replace(text.Trim(), @"\s+", " ");
        if (t.Length <= max) return t;
        var cut = t.LastIndexOf(' ', max);
        if (cut < max / 2) cut = max;
        return t[..cut].TrimEnd(',', ';', ':', ' ', '.') + "…";
    }

    /// <summary>Whole-word, case-sensitive regex matching any of the given first names.</summary>
    public static Regex FirstNamesRegex(IEnumerable<string> names)
    {
        var alternatives = names.Where(n => !string.IsNullOrWhiteSpace(n))
            .Select(n => Regex.Escape(n.Trim()))
            .Distinct()
            .OrderByDescending(n => n.Length);
        return new Regex(@"(?<![\p{L}\p{M}])(" + string.Join("|", alternatives) + @")(?![\p{L}\p{M}])",
            RegexOptions.CultureInvariant);
    }

    /// <summary>Stable 32-bit FNV-1a hash (string.GetHashCode is randomised per process).</summary>
    public static int StableHash(string s)
    {
        unchecked
        {
            uint h = 2166136261;
            foreach (var c in s)
            {
                h ^= c;
                h *= 16777619;
            }
            return (int)(h & 0x7FFFFFFF);
        }
    }
}
