using System.Globalization;
using System.Text.RegularExpressions;

namespace CareBridgeApi.Services;

/// <summary>
/// Small helpers for user-facing French text: pronoun swap for girls (vocab-fr.json GENDER_NOTE),
/// placeholders of the "say" sentences, percentages with French typography.
/// </summary>
public static class FrenchText
{
    /// <summary>No-break space, used before % and inside « ».</summary>
    public const string Nbsp = " ";

    private static readonly (Regex Pattern, string Replacement)[] FeminineRules =
    {
        // Apostrophes may be straight (Excel text) or typographic (vocabulary, built sentences).
        (new Regex(@"\bs['’]il\b"), "si elle"),
        (new Regex(@"\bS['’]il\b"), "Si elle"),
        (new Regex(@"\bIl\b"), "Elle"),
        (new Regex(@"\bil\b"), "elle"),
        (new Regex(@"\blui-même\b"), "elle-même"),
        (new Regex(@"\bde lui\b"), "d’elle"),
        (new Regex(@"\bDe lui\b"), "D’elle"),
        (new Regex(@"\b(avec|pour|sans|contre|chez|vers|après|devant|derrière|à côté de) lui\b"), "$1 elle"),
        (new Regex(@"\b([Nn]e) le\b"), "$1 la"),
        (new Regex(@"\b([Ll])e (?=(toucher|reprendre|guider|calmer|rassurer|laisser|forcer)\b)"), "${1}a "),
        (new Regex(@"(?<=\w)-le\b"), "-la"),
        (new Regex(@"\bblessé\b"), "blessée"),
        (new Regex(@"\bseul\b(?!·)"), "seule"),
    };

    /// <summary>
    /// Vocabulary sentences are written with "il / lui / le" as placeholder: swap them for a girl
    /// (Excel <c>sexe = F</c>). Never shows "il/elle".
    /// </summary>
    public static string ForSex(string? text, string? sex)
    {
        if (string.IsNullOrEmpty(text)) return text ?? string.Empty;
        if (!string.Equals(sex, "F", StringComparison.OrdinalIgnoreCase)) return text;
        foreach (var (pattern, replacement) in FeminineRules) text = pattern.Replace(text, replacement);
        return text;
    }

    /// <summary>
    /// Fills <c>{prenom}</c> and <c>{referent}</c> in a "say" sentence. Without a first name (generic guidance),
    /// the name is dropped and the sentence stays correct ("Regarde : d'abord ça, et après ça.").
    /// </summary>
    public static string FillSay(string text, string? firstName, string? referentName)
    {
        if (string.IsNullOrWhiteSpace(firstName))
        {
            text = Regex.Replace(text, @"^\{prenom\},\s*", "");
            text = Regex.Replace(text, @"\s*\{prenom\}", "");
            text = Capitalize(text);
        }
        else
        {
            text = text.Replace("{prenom}", firstName);
        }
        return text.Replace("{referent}", string.IsNullOrWhiteSpace(referentName) ? "un adulte que tu connais" : referentName);
    }

    /// <summary>0.88 → "88 %" (no-break space).</summary>
    public static string Percent(double rate) =>
        Math.Round(rate * 100, MidpointRounding.AwayFromZero).ToString(CultureInfo.InvariantCulture) + Nbsp + "%";

    /// <summary>« text » with no-break spaces.</summary>
    public static string Quote(string text) => "«" + Nbsp + text + Nbsp + "»";

    /// <summary>Typographic apostrophe: "l'acte" → "l’acte". For text shown as-is (never codes).</summary>
    public static string Apostrophes(string text) => string.IsNullOrEmpty(text) ? text : text.Replace('\'', '’');

    /// <inheritdoc cref="Apostrophes(string)"/>
    public static string? ApostrophesOrNull(string? text) => text is null ? null : Apostrophes(text);

    public static string Capitalize(string text) =>
        string.IsNullOrEmpty(text) ? text : char.ToUpper(text[0], CultureInfo.GetCultureInfo("fr-FR")) + text[1..];

    public static string LowerFirst(string text) =>
        string.IsNullOrEmpty(text) || (text.Length > 1 && char.IsUpper(text[1]))
            ? text
            : char.ToLower(text[0], CultureInfo.GetCultureInfo("fr-FR")) + text[1..];

    /// <summary>Date in plain French: "3 juin 2025".</summary>
    public static string Date(DateOnly date) => date.ToString("d MMMM yyyy", CultureInfo.GetCultureInfo("fr-FR"));
}
