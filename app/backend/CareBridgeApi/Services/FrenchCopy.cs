using System.Text.RegularExpressions;

namespace CareBridgeApi.Services;

/// <summary>
/// French copy helpers for backend-generated text (spec §7.7): dates "mardi 30 juin", times "12 h 13",
/// pronouns from Excel `sexe`, plain-language phrases for slots, triggers and strategies.
/// Culture-independent on purpose (the container may run in invariant globalization mode).
/// </summary>
public static class Fr
{
    public static readonly string[] Weekdays = { "dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi" };
    public static readonly string[] Months =
        { "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre" };

    /// <summary>Excel weekday codes of `jours_presence` / `nuits_internat` / `rythme_hebdomadaire.jour`.</summary>
    public static string DayCode(DayOfWeek d) => d switch
    {
        DayOfWeek.Monday => "LUN",
        DayOfWeek.Tuesday => "MAR",
        DayOfWeek.Wednesday => "MER",
        DayOfWeek.Thursday => "JEU",
        DayOfWeek.Friday => "VEN",
        DayOfWeek.Saturday => "SAM",
        _ => "DIM",
    };

    /// <summary>1 = lundi … 7 = dimanche.</summary>
    public static int IsoWeekday(DayOfWeek d) => d == DayOfWeek.Sunday ? 7 : (int)d;

    public static string Weekday(DateOnly d) => Weekdays[(int)d.DayOfWeek];

    /// <summary>"mardi 30 juin" (adds the year when it differs from <paramref name="refYear"/>).</summary>
    public static string Date(DateOnly d, int? refYear = null) =>
        $"{Weekday(d)} {(d.Day == 1 ? "1er" : d.Day.ToString())} {Months[d.Month - 1]}" +
        (refYear is int y && y != d.Year ? $" {d.Year}" : "");

    /// <summary>"30 juin 2026" (no weekday).</summary>
    public static string ShortDate(DateOnly d) => $"{(d.Day == 1 ? "1er" : d.Day.ToString())} {Months[d.Month - 1]} {d.Year}";

    public static string MonthName(int month) => Months[month - 1];

    /// <summary>"12 h 13".</summary>
    public static string Time(TimeOnly t) => $"{t.Hour} h {t.Minute:00}";

    public static string Time(DateTime t) => Time(TimeOnly.FromDateTime(t));

    public static string Plural(int n, string singular, string? plural = null) =>
        $"{n} {(n is 0 or 1 ? singular : plural ?? singular + "s")}";

    /// <summary>"5 fois sur 5" (novice) or "5/5" (expert).</summary>
    public static string Ratio(int helped, int tried, bool expert, bool shortForm = false) =>
        expert ? $"{helped}/{tried}" : shortForm ? $"{helped} sur {tried}" : $"{helped} fois sur {tried}";

    public static string UpperFirst(string s) => string.IsNullOrEmpty(s) ? s : char.ToUpperInvariant(s[0]) + s[1..];

    public static string LowerFirst(string s)
    {
        if (string.IsNullOrEmpty(s)) return s;
        // keep acronyms ("ES", "DITEP") as they are
        if (s.Length > 1 && char.IsUpper(s[1])) return s;
        return char.ToLowerInvariant(s[0]) + s[1..];
    }

    private static readonly string[] PlacePrepositions = { "dans ", "chez ", "à ", "au ", "aux ", "en ", "sur ", "devant ", "près ", "pendant " };
    private static readonly HashSet<string> FeminineNouns = new(StringComparer.OrdinalIgnoreCase)
    {
        "maison", "piscine", "cour", "cantine", "classe", "gare", "plage", "pharmacie", "boulangerie", "salle d’attente",
    };

    /// <summary>
    /// A free place label from the journal or the seed, as a phrase that follows "un moment de tension …":
    /// "Maison" / "À la maison" → "à la maison", "Dans la voiture" → "dans la voiture", "Dehors" → "dehors",
    /// "Supermarché" → "au supermarché", "Arrêt du taxi" → "à l’arrêt du taxi". Empty for a blank label.
    /// </summary>
    public static string PlacePhrase(string? label)
    {
        if (string.IsNullOrWhiteSpace(label)) return "";
        var p = LowerFirst(label.Trim().TrimEnd('.'));
        var lower = p.ToLowerInvariant();
        if (lower == "dehors" || lower == "ailleurs" || PlacePrepositions.Any(x => lower.StartsWith(x, StringComparison.Ordinal))) return p;
        if (lower.StartsWith("la ") || lower.StartsWith("l’") || lower.StartsWith("l'")) return "à " + p;
        if (lower.StartsWith("le ")) return "au " + p[3..];
        if (lower.StartsWith("les ")) return "aux " + p[4..];
        if (lower is "voiture" or "rue") return "dans la " + p;
        if (FeminineNouns.Contains(lower)) return "à la " + p;
        return "aeiouyéèêàâîôh".Contains(lower[0]) ? "à l’" + p : "au " + p;
    }

    /// <summary>Cuts a label at its first comma or parenthesis: "Un rire nerveux, pas à sa place" → "Un rire nerveux".</summary>
    public static string Core(string s)
    {
        var i = s.IndexOfAny(new[] { ',', '(' });
        return (i > 0 ? s[..i] : s).Trim();
    }

    public static string EndSentence(string s)
    {
        s = s.TrimEnd();
        if (s.Length == 0) return s;
        return s[^1] is '.' or '!' or '?' or '»' or '…' ? s : s + ".";
    }

    /// <summary>"enfant" under 12, "jeune" from 12 (spec V24).</summary>
    public static string ChildNoun(int? age) => Pronouns.ChildNoun(age);

    // ------------------------------------------------------------------
    // Pronouns: vocab sentences are written with "il" / "lui" / "le" (GENDER_NOTE in vocab-fr.json).
    // ------------------------------------------------------------------

    /// <summary>Agreements on top of the shared pronoun swap (<see cref="FrenchText.ForSex"/>).</summary>
    private static readonly (Regex Pattern, string Replacement)[] FeminineAgreements =
    {
        (new Regex(@"\bapaisé\b"), "apaisée"),
        (new Regex(@"\bfatigué\b"), "fatiguée"),
        (new Regex(@"\bséparé\b"), "séparée"),
        (new Regex(@"\btraité\b"), "traitée"),
        (new Regex(@"\b([Ll])e (?=(reprenez|touchez|laissez|connaît|connaissait|met)\b)"), "${1}a "),
    };

    /// <summary>Adapts an "il"-written sentence to the child's sex (Excel `sexe`: G | F).</summary>
    public static string Gender(string? text, string? sex)
    {
        if (string.IsNullOrEmpty(text) || !string.Equals(sex, "F", StringComparison.OrdinalIgnoreCase)) return text ?? string.Empty;
        text = FrenchText.ForSex(text, sex);
        foreach (var (pattern, replacement) in FeminineAgreements) text = pattern.Replace(text, replacement);
        return text;
    }

    /// <summary>"Il" / "Elle".</summary>
    public static string Subject(string? sex) => UpperFirst(Pronouns.For(sex).Subject);

    /// <summary>"" or "e" for past participles.</summary>
    public static string E(string? sex) => Pronouns.For(sex).AgreementE;

    // ------------------------------------------------------------------
    // Slots (S1…S9): "à midi" (when), "Midi" (subject of a sentence)
    // ------------------------------------------------------------------

    public static string SlotWhen(string? slot) => slot switch
    {
        "S1" => "au lever",
        "S2" => "à l’arrivée du matin",
        "S3" => "le matin, en classe",
        "S4" => "à midi",
        "S5" => "l’après-midi",
        "S6" => "au goûter et au retour",
        "S7" => "en soirée",
        "S8" => "au coucher",
        "S9" => "la nuit",
        _ => "dans la journée",
    };

    /// <summary>Time of day without the DITEP activity, for episodes at home or outside: "le matin", "en fin d'après-midi".</summary>
    public static string TimeOfDay(string? slot) => slot switch
    {
        "S1" => "au lever",
        "S2" or "S3" => "le matin",
        "S4" => "à midi",
        "S5" => "l’après-midi",
        "S6" => "en fin d’après-midi",
        "S7" => "en soirée",
        "S8" => "au coucher",
        "S9" => "la nuit",
        _ => "dans la journée",
    };

    public static string SlotNoun(string? slot) => slot switch
    {
        "S1" => "Le lever",
        "S2" => "L’arrivée du matin",
        "S3" => "La matinée en classe",
        "S4" => "Midi",
        "S5" => "L’après-midi",
        "S6" => "Le goûter et le retour",
        "S7" => "La soirée",
        "S8" => "Le coucher",
        "S9" => "La nuit",
        _ => "Ce moment",
    };

    /// <summary>Relative opening for an episode of today: "Ce midi", "Ce matin"…</summary>
    public static string TodayWhen(string? slot) => slot switch
    {
        "S1" or "S2" or "S3" => "Ce matin",
        "S4" => "Ce midi",
        "S5" or "S6" => "Cet après-midi",
        "S7" or "S8" => "Ce soir",
        "S9" => "Cette nuit",
        _ => "Aujourd’hui",
    };

    // ------------------------------------------------------------------
    // Triggers: "Quand …" clauses (brief item 1)
    // ------------------------------------------------------------------

    private static readonly Dictionary<string, string> TriggerWhen = new()
    {
        ["DEC_CHANGEMENT_REFERENT"] = "Quand son adulte habituel est absent ou remplacé",
        ["DEC_SEPARATION_FAMILLE"] = "Quand il est séparé de sa famille (fin ou annulation de visite)",
        ["DEC_RETOUR_WE"] = "Au retour du week-end ou des vacances",
        ["DEC_SOIR_COUCHER"] = "Au moment du coucher",
        ["DEC_FRUSTRATION_SCOLAIRE"] = "Quand il rate un exercice devant les autres",
        ["DEC_CONSIGNE_CONTRAINTE"] = "Quand une consigne lui semble une contrainte (ranger, arrêter)",
        ["DEC_MOQUERIE_PAIRS"] = "Quand un autre enfant se moque de lui",
        ["DEC_TRANSITION"] = "Quand on change d’activité ou de lieu",
        ["DEC_CHANGEMENT_PLANNING"] = "Quand le programme change sans prévenir",
        ["DEC_CONTACT_PHYSIQUE"] = "Quand on le touche sans prévenir",
        ["DEC_VOIX_FORTE_ADULTE"] = "Quand un adulte hausse le ton",
        ["DEC_SENTIMENT_INJUSTICE"] = "Quand il se sent traité injustement",
        ["DEC_SANCTION_PERCUE_INJUSTE"] = "Quand une sanction lui paraît trop dure",
        ["DEC_NOUVELLES_DEFAVORABLES"] = "Quand il reçoit une mauvaise nouvelle",
        ["DEC_BRUIT_SENSORIEL"] = "Quand il y a trop de bruit, de monde ou de lumière",
        ["DEC_CONFLIT_PAIR"] = "Quand il se dispute avec un autre enfant",
        ["DEC_REFUS_DEMANDE"] = "Quand un adulte lui dit « non »",
        ["DEC_ATTENTE"] = "Quand il doit attendre longtemps",
        ["DEC_PRIVATION_OBJET"] = "Quand on lui retire un objet (téléphone, console)",
        ["DEC_ANNIVERSAIRE_EVENEMENT"] = "Quand une date lui rappelle un moment douloureux",
        ["DEC_CONTAGION_GROUPE"] = "Quand l’agitation d’un autre enfant se propage",
    };

    public static string TriggerClause(string code, string fallbackLabel, string? sex) =>
        Gender(TriggerWhen.TryGetValue(code, out var s) ? s : "Quand : " + LowerFirst(fallbackLabel), sex);

    // ------------------------------------------------------------------
    // Strategies: infinitive phrases for the brief ("Lui montrer la suite du programme")
    // ------------------------------------------------------------------

    private static readonly Dictionary<string, string> StrategyPhrase = new()
    {
        ["STR_ANTICIPATION_VISUELLE"] = "Lui montrer la suite du programme",
        ["STR_DISTANCE_ESPACE"] = "Prendre de la distance",
        ["STR_ECOUTE_REFORMULATION"] = "L’écouter et redire ce qu’il ressent",
        ["STR_CHANGEMENT_INTERLOCUTEUR"] = "Passer le relais à un adulte qu’il connaît bien",
        ["STR_PRESENCE_CALME"] = "Rester près de lui, calme, sans parler",
        ["STR_REDUCTION_STIMULI"] = "Réduire le bruit et la lumière",
        ["STR_CHOIX_LIMITE"] = "Lui proposer un choix entre deux options",
        ["STR_PAUSE_ACCOMPAGNEE"] = "Faire une pause avec lui, à l’écart",
        ["STR_HUMOUR"] = "Détendre l’atmosphère avec un peu d’humour",
        ["STR_NEGOCIATION"] = "Aménager la consigne avec lui",
        ["STR_RECONNAISSANCE_EMOTION"] = "Nommer son émotion",
        ["STR_ACTIVITE_DERIVATIVE"] = "Lui proposer de bouger (marcher, dessiner)",
    };

    public static string StrategyInfinitive(string code, string simpleLabel, string? sex) =>
        Gender(StrategyPhrase.TryGetValue(code, out var s) ? s : Core(simpleLabel), sex);

    /// <summary>Replaces {prenom} and {referent} in a vocab "say" sentence.</summary>
    public static string Fill(string text, string firstName, string? referentName) =>
        text.Replace("{prenom}", firstName).Replace("{referent}", referentName ?? "un adulte qu’il connaît");
}
