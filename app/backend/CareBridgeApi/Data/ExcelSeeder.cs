using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using CareBridgeApi.Models;
using Microsoft.Extensions.Logging;

namespace CareBridgeApi.Data;

/// <summary>
/// Loads <c>Seed/excel/*.json</c> (one file per workbook sheet, French column names, text values)
/// into the typed tables (spec §5.2, §5.3), joined with <c>Seed/generated/vocab-fr.json</c> for the
/// plain-language wording of every code. Also fills the colleague's catalogues (behaviour types,
/// interventions, outcomes) and junction tables so that his analytics work on the Excel data.
/// </summary>
public static class ExcelSeeder
{
    public const string SourceExcel = "EXCEL";

    /// <summary>Colleague's outcome names (his 4 rows), keyed by the Excel <c>evolution</c> they stand for.</summary>
    public const string OutcomeSuccessful = "Successful";
    public const string OutcomePartial = "Partially Successful";
    public const string OutcomeIneffective = "Ineffective";
    public const string OutcomeAdverse = "Adverse";

    /// <summary>G13: safety weights of the TYPE_VIOLENCE codes for the colleague's BehaviourTypes.</summary>
    private static readonly Dictionary<string, int> SafetyWeights = new()
    {
        ["VIO_PAIR"] = 4, ["VIO_ADULTE"] = 4, ["VIO_SOI"] = 4, ["FUGUE"] = 4,
        ["VIO_OBJET"] = 3,
        ["VIO_VERBALE"] = 2, ["CRISE_SENSORIELLE"] = 2,
        ["VIO_SYMBOLIQUE"] = 1,
    };

    public static void Seed(CareBridgeDbContext db, string excelDir, ILogger logger)
    {
        var vocab = SeedJson.ReadObject(Path.Combine(SeedFiles.GeneratedDir, "vocab-fr.json"));
        var sitePlan = SeedJson.ReadObject(Path.Combine(SeedFiles.GeneratedDir, "site-plan.json"));
        List<SeedRow> Sheet(string name) => SeedJson.ReadRows(Path.Combine(excelDir, name + ".json"));

        // ---- Reference sheets
        var units = Sheet("unites").Select(r => new Unit
        {
            UnitId = r.Req("id_unite"),
            Name = r.Str("nom") ?? "",
            Type = r.Str("type"),
            AgeMin = r.Int("age_min"),
            AgeMax = r.Int("age_max"),
            Capacity = r.Int("capacite"),
            SimulatedHeadcount = r.Int("effectif_simule"),
            Rhythm = r.Str("rythme"),
            Particularities = r.Str("particularites"),
        }).ToList();
        db.Units.AddRange(units);

        var planById = sitePlan.GetProperty("places").EnumerateArray()
            .ToDictionary(p => p.GetProperty("id").GetString()!);
        var places = Sheet("lieux").Select(r =>
        {
            var id = r.Req("lieu_id");
            var v = SeedJson.Entry(vocab, "LIEU", id);
            planById.TryGetValue(id, out var plan);
            var hasPlan = plan.ValueKind == JsonValueKind.Object;
            return new Place
            {
                PlaceId = id,
                Label = r.Str("libelle") ?? id,
                SpaceType = r.Str("type_espace"),
                Characteristics = r.Str("caracteristiques"),
                LabelSimple = SeedJson.Str(v, "simple"),
                Icon = SeedJson.Str(v, "icon") ?? (hasPlan ? SeedJson.Str(plan, "icon") : null),
                PlanX = hasPlan ? SeedJson.Dbl(plan, "x") : null,
                PlanY = hasPlan ? SeedJson.Dbl(plan, "y") : null,
                PlanW = hasPlan ? SeedJson.Dbl(plan, "w") : null,
                PlanH = hasPlan ? SeedJson.Dbl(plan, "h") : null,
                Outdoor = hasPlan && SeedJson.Str(plan, "kind") == "outdoor",
            };
        }).ToList();
        db.Places.AddRange(places);

        db.WeeklyRhythm.AddRange(Sheet("rythme_hebdomadaire").Select(r => new WeeklyRhythm
        {
            UnitId = r.Req("id_unite"),
            Day = r.Req("jour"),
            Slot = r.Req("creneau"),
            Label = r.Str("libelle"),
            Start = r.Time("debut"),
            End = r.Time("fin"),
            ActivityType = r.Str("activite_type"),
            ReferenceGroupSize = r.Int("taille_groupe_reference"),
            StaffPlanned = r.Int("effectif_theorique"),
            ChildrenPerAdult = r.Dbl("ratio_jeunes_par_adulte"),
        }));

        var staff = Sheet("equipe").Select(r => new StaffMember
        {
            StaffId = r.Req("id_pro"),
            FirstName = r.Str("prenom_fictif") ?? "",
            Gender = r.Str("genre"),
            Role = r.Str("role"),
            Unit = r.Str("unite_affectation"),
            ContractStatus = r.Str("statut"),
            SeniorityMonths = r.Int("anciennete_mois"),
            DeescalationTrained = r.Bool("formation_desescalade"),
            WorkTime = r.Str("temps_travail"),
        }).ToList();
        db.StaffMembers.AddRange(staff);
        var staffById = staff.ToDictionary(s => s.StaffId);

        db.CalendarDays.AddRange(Sheet("calendrier").Select(r => new CalendarDay
        {
            Date = r.Date("date") ?? throw new InvalidDataException("calendrier: date manquante"),
            Weekday = r.Str("jour_semaine"),
            Status = r.Str("statut") ?? "OUVERT",
            Reason = r.Str("motif"),
            PostHoliday = r.Bool("post_vacances_7j") ?? false,
        }));

        // ---- Codes, joined with the generated plain-language vocabulary
        var codes = Sheet("codes").Select(r =>
        {
            var code = r.Req("code");
            var family = r.Req("famille");
            var v = SeedJson.Entry(vocab, family, code);
            return new CodeEntry
            {
                Code = code,
                Family = family,
                Label = r.Str("libelle") ?? code,
                LabelSimple = SeedJson.Str(v, "simple"),
                Short = SeedJson.Str(v, "short"),
                Icon = SeedJson.Str(v, "icon"),
                Tone = SeedJson.Str(v, "tone"),
                Action = SeedJson.Str(v, "action"),
                Say = SeedJson.Str(v, "say"),
                Polarity = SeedJson.Str(v, "polarity"),
                Tags = SeedJson.JoinedArray(v, "tags"),
                Topic = SeedJson.Str(v, "topic"),
                PlanB = SeedJson.Bool(v, "planB"),
                SelfHarm = SeedJson.Bool(v, "selfHarm"),
                ExpertOnly = SeedJson.Bool(v, "expertOnly"),
            };
        }).ToList();
        db.Codes.AddRange(codes);
        var missingVocab = codes.Where(c => c.LabelSimple is null).Select(c => c.Code).ToList();
        if (missingVocab.Count > 0)
            logger.LogWarning("ExcelSeeder: no vocab-fr.json entry for {Codes}", string.Join(", ", missingVocab));

        db.LifeEvents.AddRange(Sheet("evenements").Select(r => new LifeEvent
        {
            EventId = r.Req("id_evenement"),
            Date = r.Date("date") ?? throw new InvalidDataException("evenements: date manquante"),
            Scope = r.Str("portee") ?? "",
            ChildId = r.Str("id_jeune"),
            UnitId = r.Str("id_unite"),
            Type = r.Str("type_evenement") ?? "",
            Outcome = r.Str("issue"),
            Description = r.Str("description"),
            Source = SourceExcel,
        }));

        // ---- Colleague's catalogues, built from the codes (saved now so the junctions get their ids)
        db.BehaviourTypes.AddRange(codes.Where(c => c.Family == "TYPE_VIOLENCE").Select(c => new BehaviourType
        {
            BehaviourName = c.Label,
            Category = c.Short ?? "Comportement",
            BaseSafetyWeight = SafetyWeights.GetValueOrDefault(c.Code, 1),
            Code = c.Code,
            Description = c.LabelSimple,
            IsActive = true,
        }));
        db.Interventions.AddRange(codes.Where(c => c.Family is "DESESCALADE" or "CONTENANCE").Select(c => new Intervention
        {
            InterventionName = c.Label,
            Category = c.Family,
            Description = c.Action ?? c.LabelSimple,
            Code = c.Code,
            IsActive = true,
        }));
        db.InterventionOutcomes.AddRange(
            new InterventionOutcome { OutcomeName = OutcomeSuccessful, EffectivenessScore = 1.0 },
            new InterventionOutcome { OutcomeName = OutcomePartial, EffectivenessScore = 0.5 },
            new InterventionOutcome { OutcomeName = OutcomeIneffective, EffectivenessScore = 0.0 },
            new InterventionOutcome { OutcomeName = OutcomeAdverse, EffectivenessScore = -1.0 });
        db.SaveChanges();

        var catalog = IncidentCatalog.Load(db);

        // ---- Children (colleague's ChildProfiles, extended), their DO / DON'T and file memory notes
        var jeunes = Sheet("jeunes");
        var roleVocab = vocab.TryGetProperty("ROLE", out var roles) ? roles : default;
        foreach (var r in jeunes)
        {
            var child = MapChild(r, staffById, catalog, roleVocab);
            db.ChildProfiles.Add(child);
            db.ChildSupportInstructions.AddRange(SupportInstructions(child, staffById, catalog));
            db.MemoryNotes.AddRange(FileMemoryNotes(child));
        }

        // ---- Incidents + junctions (navigation collections, one SaveChanges)
        var incidents = Sheet("incidents").Select(r => MapIncident(r, SourceExcel, catalog)).ToList();
        db.Incidents.AddRange(incidents);
        db.SaveChanges();

        logger.LogInformation(
            "ExcelSeeder: {Children} children, {Incidents} incidents, {Events} events, {Staff} staff, {Places} places, {Units} units, {Codes} codes",
            jeunes.Count, incidents.Count, db.LifeEvents.Local.Count, staff.Count, places.Count, units.Count, codes.Count);
    }

    // ------------------------------------------------------------------------------------------
    // Children
    // ------------------------------------------------------------------------------------------

    private static ChildProfile MapChild(SeedRow r, Dictionary<string, StaffMember> staffById,
        IncidentCatalog catalog, JsonElement roleVocab)
    {
        var referentId = r.Str("id_referent");
        var referent = referentId is not null && staffById.TryGetValue(referentId, out var s) ? s : null;
        var admission = r.Date("date_admission");
        var fileUpdated = r.Date("date_derniere_maj_dossier");
        var crisisPlan = r.Date("date_maj_plan_de_crise");
        var triggerCodes = r.Str("declencheurs_connus");

        string? referentRef = null;
        if (referent is not null)
        {
            var roleLabel = SeedJson.Str(SeedJson.Entry(roleVocab, referent.Role), "label") ?? referent.Role;
            referentRef = roleLabel is null
                ? $"Référent·e : {referent.FirstName}"
                : $"Référent·e : {referent.FirstName} ({roleLabel})";
        }

        return new ChildProfile
        {
            ChildId = r.Req("id_jeune"),
            FirstName = r.Str("prenom_fictif") ?? "",
            LastName = "",
            DateOfBirth = null,
            KnownConditions = r.Str("diagnostics_poses"),
            DevelopmentalNotes = r.Str("diagnostic_fonctionnel"),
            KnownTriggersSummary = Truncate(string.Join(", ", SeedJson.Split(triggerCodes).Select(catalog.Label)), 500),
            EmergencyContactRef = referentRef,
            CarePlanReference = crisisPlan is { } d ? $"Plan de crise, mis à jour le {FrenchDate(d)}" : null,
            IsActive = true,
            CreatedAt = (admission ?? new DateOnly(2025, 9, 1)).ToDateTime(TimeOnly.MinValue),
            UpdatedAt = (fileUpdated ?? admission ?? new DateOnly(2025, 9, 1)).ToDateTime(TimeOnly.MinValue),

            Sex = r.Str("sexe"),
            BirthYear = r.Int("annee_naissance"),
            AgeAtStart = r.Int("age_au_01_09_2025"),
            AdmissionDate = admission,
            SeniorityMonthsAtStart = r.Int("anciennete_mois_au_01_09_2025"),
            CareMode = r.Str("modalite_accueil"),
            PresenceDays = r.Str("jours_presence"),
            BoardingNights = r.Str("nuits_internat"),
            UnitId = r.Str("id_unite"),
            TeachingGroup = r.Str("groupe_ue"),
            HomeSector = r.Str("secteur_domicile"),
            TravelMinutes = r.Int("temps_trajet_min"),
            AseStatus = r.Str("statut_ase"),
            LivingPlaceChanges = r.Int("nb_changements_lieu_vie"),
            FamilyContext = r.Str("contexte_familial"),
            Siblings = r.Str("fratrie"),
            DocumentedHistory = r.Str("antecedents_documentes"),
            DiagnosticHypotheses = r.Str("hypotheses_diagnostiques"),
            Medication = r.Bool("traitement_medicamenteux"),
            ExternalCare = r.Str("suivi_soins_externes"),
            Schooling = r.Str("scolarite"),
            SchoolLevel = r.Str("niveau_scolaire"),
            AssessmentDone = r.Bool("bilan_realise"),
            Needs = r.Str("besoins"),
            Fragilities = r.Str("fragilites"),
            ProtectiveFactors = r.Str("facteurs_protecteurs"),
            KnownTriggerCodes = triggerCodes,
            KnownSignCodes = r.Str("signes_precurseurs_connus"),
            KnownHelpCodes = r.Str("strategies_efficaces_connues"),
            KnownAvoidCodes = r.Str("strategies_a_eviter_connues"),
            CrisisPlanUpdatedOn = crisisPlan,
            ReferentId = referentId,
            FileUpdatedOn = fileUpdated,
            Source = SourceExcel,
        };
    }

    /// <summary>One DO per known helpful strategy, one DONT per strategy to avoid (§5.3).</summary>
    private static IEnumerable<ChildSupportInstruction> SupportInstructions(ChildProfile child,
        Dictionary<string, StaffMember> staffById, IncidentCatalog catalog)
    {
        var validatedBy = child.ReferentId is not null && staffById.TryGetValue(child.ReferentId, out var s) ? s.FirstName : null;
        var reviewed = child.CrisisPlanUpdatedOn?.ToDateTime(TimeOnly.MinValue);
        var female = string.Equals(child.Sex, "F", StringComparison.OrdinalIgnoreCase);

        IEnumerable<ChildSupportInstruction> Make(string? codes, string type, string priority) =>
            SeedJson.Split(codes).Select(code => new ChildSupportInstruction
            {
                ChildId = child.ChildId,
                InstructionType = type,
                InstructionText = Pronoun.Adapt(catalog.ActionText(code), female),
                Priority = priority,
                Source = "Plan de crise (dossier DITEP)",
                ValidatedBy = validatedBy,
                LastReviewedAt = reviewed,
                IsActive = true,
            });

        return Make(child.KnownHelpCodes, "DO", "Standard")
            .Concat(Make(child.KnownAvoidCodes, "DONT", "High"));
    }

    /// <summary>Kind <c>file</c> memory notes: each item of besoins, fragilites, facteurs_protecteurs (§5.3).</summary>
    private static IEnumerable<MemoryNote> FileMemoryNotes(ChildProfile child)
    {
        var createdAt = (child.FileUpdatedOn ?? child.AdmissionDate ?? new DateOnly(2025, 9, 1)).ToDateTime(TimeOnly.MinValue);
        IEnumerable<MemoryNote> Make(string? joined, string field) =>
            SeedJson.Split(joined).Select(text => new MemoryNote
            {
                ChildId = child.ChildId,
                Text = char.ToUpperInvariant(text[0]) + text[1..], // shown alone: "réactions fortes…" → "Réactions fortes…"
                Kind = "file",
                Source = $"Dossier DITEP · {field}",
                Pinned = false,
                CreatedAt = createdAt,
            });

        return Make(child.Needs, "besoins")
            .Concat(Make(child.Fragilities, "fragilités"))
            .Concat(Make(child.ProtectiveFactors, "facteurs protecteurs"));
    }

    // ------------------------------------------------------------------------------------------
    // Incidents (shared with the family episodes of GeneratedSeeder, same columns)
    // ------------------------------------------------------------------------------------------

    /// <summary>Maps one row with the Excel `incidents` columns to an <see cref="Incident"/> plus its junctions (§5.3).</summary>
    internal static Incident MapIncident(SeedRow r, string source, IncidentCatalog catalog)
    {
        var code = r.Req("id_incident");
        var date = r.Date("date") ?? throw new InvalidDataException($"{code}: date manquante");
        var time = r.Time("heure") ?? TimeOnly.MinValue;
        var at = date.ToDateTime(time);
        var gravity = r.Int("gravite");
        var outcome = r.Str("evolution");

        var incident = new Incident
        {
            IncidentCode = code,
            ChildId = r.Req("id_jeune"),
            IncidentDate = at,
            Context = Truncate(r.Str("activite_en_cours") ?? "", 100),
            DurationMinutes = r.Int("duree_crise_min"),
            Severity = gravity switch { 0 => "Low", 1 => "Medium", >= 2 => "High", _ => "Medium" },
            Description = r.Str("recit_libre"),
            RecordedByRole = r.Str("role_premier_intervenant"),
            CreatedAt = at,

            Weekday = r.Str("jour_semaine"),
            Month = r.Str("mois"),
            UnitId = r.Str("id_unite_jeune"),
            Slot = r.Str("creneau"),
            PlaceId = r.Str("lieu_id"),
            GroupSize = r.Int("nb_jeunes_dans_groupe"),
            StaffPlanned = r.Int("effectif_theorique"),
            StaffPresent = r.Int("effectif_present"),
            ResponderId = r.Str("id_pro_premier_intervenant"),
            ResponderKnowsChild = r.Bool("pro_connait_jeune"),
            TriggerCode = r.Str("declencheur_identifie_equipe"),
            SignCodes = r.Str("signes_precurseurs_observes"),
            SignsToActMinutes = r.Int("delai_signes_acte_min"),
            DeescalationAttempted = r.Bool("desescalade_tentee"),
            StrategyCodes = r.Str("techniques_desescalade"),
            Outcome = outcome,
            ViolenceType = r.Str("type_violence_principal"),
            Target = r.Str("cible"),
            ActingOut = r.Bool("passage_a_lacte"),
            ContainmentCodes = r.Str("contenance_mesures"),
            PhysicalContainment = r.Bool("recours_contenance_physique"),
            PhysicalContainmentMinutes = r.Int("duree_contenance_physique_min"),
            Gravity = gravity,
            ChildInjury = r.Str("blessure_jeune"),
            PeerInjury = r.Str("blessure_pair"),
            StaffInjury = r.Str("blessure_professionnel"),
            PropertyDamage = r.Str("degats_materiels"),
            Care = r.Str("soins"),
            ExternalIntervention = r.Str("intervention_exterieure"),
            TeamDebrief = r.Bool("debriefing_equipe"),
            TeamDebriefDelayDays = r.Int("delai_debriefing_equipe_j"),
            ChildDebrief = r.Bool("debriefing_jeune"),
            ChildDebriefDelayDays = r.Int("delai_debriefing_jeune_j"),
            ManagerDecision = r.Str("decision_cadre"),
            FamilyInformed = r.Bool("famille_informee"),
            AseInformed = r.Bool("ase_informee"),
            IncidentReportFiled = r.Bool("fei_remplie"),
            PreviousIncidentCode = r.Str("incident_precedent_id"),
            ChildWords = r.Str("parole_du_jeune_debrief"),
            Source = source,
        };

        // One behaviour (type_violence_principal)
        if (incident.ViolenceType is { } vt && catalog.BehaviourIds.TryGetValue(vt, out var behaviourId))
        {
            incident.IncidentBehaviours.Add(new IncidentBehaviour { BehaviourTypeId = behaviourId });
        }

        // One confirmed trigger when the team identified it
        if (incident.TriggerCode is { } trig && trig != "NON_IDENTIFIE")
        {
            incident.IncidentTriggers.Add(new IncidentTrigger
            {
                TriggerName = Truncate(catalog.Label(trig), 150),
                IsConfirmed = true,
                ConfidenceLevel = "Confirmed",
            });
        }

        // One intervention per de-escalation technique, outcome from the incident's evolution
        var outcomeName = outcome switch
        {
            "DESESCALADE_REUSSIE" => OutcomeSuccessful,
            "CRISE_SANS_ATTEINTE" => OutcomePartial,
            "PASSAGE_A_LACTE" => OutcomeIneffective,
            _ => null,
        };
        if (outcomeName is not null && catalog.OutcomeIds.TryGetValue(outcomeName, out var outcomeId))
        {
            foreach (var strategy in SeedJson.Split(incident.StrategyCodes).Distinct())
            {
                if (!catalog.InterventionIds.TryGetValue(strategy, out var interventionId)) continue;
                incident.IncidentInterventions.Add(new IncidentIntervention
                {
                    InterventionId = interventionId,
                    OutcomeId = outcomeId,
                    WasSustained = outcomeName == OutcomeSuccessful,
                });
            }
        }

        return incident;
    }

    private static readonly string[] FrenchMonths =
    {
        "janvier", "février", "mars", "avril", "mai", "juin",
        "juillet", "août", "septembre", "octobre", "novembre", "décembre",
    };

    /// <summary>"17 août 2025" (no dependency on the container's ICU data).</summary>
    internal static string FrenchDate(DateOnly d) =>
        $"{(d.Day == 1 ? "1er" : d.Day.ToString(CultureInfo.InvariantCulture))} {FrenchMonths[d.Month - 1]} {d.Year}";

    internal static string Truncate(string s, int max) => s.Length <= max ? s : s[..max];
}

/// <summary>Catalogue ids and code wording needed to build incidents and their junctions.</summary>
internal sealed class IncidentCatalog
{
    public Dictionary<string, int> BehaviourIds { get; private init; } = new();
    public Dictionary<string, int> InterventionIds { get; private init; } = new();
    public Dictionary<string, int> OutcomeIds { get; private init; } = new();
    private Dictionary<string, CodeEntry> Codes { get; init; } = new();

    public static IncidentCatalog Load(CareBridgeDbContext db) => new()
    {
        BehaviourIds = db.BehaviourTypes.Where(b => b.Code != null).ToDictionary(b => b.Code!, b => b.BehaviourTypeId),
        InterventionIds = db.Interventions.Where(i => i.Code != null).ToDictionary(i => i.Code!, i => i.InterventionId),
        OutcomeIds = db.InterventionOutcomes.ToDictionary(o => o.OutcomeName, o => o.OutcomeId),
        Codes = db.Codes.ToDictionary(c => c.Code),
    };

    /// <summary>Excel label (expert vocabulary) of a code, or the code itself.</summary>
    public string Label(string code) => Codes.TryGetValue(code, out var c) ? c.Label : code;

    /// <summary>Instruction sentence for a strategy: vocab action, else plain label, else Excel label.</summary>
    public string ActionText(string code) =>
        Codes.TryGetValue(code, out var c) ? c.Action ?? c.LabelSimple ?? c.Label : code;
}

/// <summary>
/// vocab-fr.json sentences use "il" as placeholder (GENDER_NOTE); for a girl the stored instruction is
/// rewritten (subject il → elle, stressed lui → elle after a preposition, object le → la).
/// The indirect object "lui" ("Laissez-lui") is the same for both and stays.
/// </summary>
internal static class Pronoun
{
    private static readonly (Regex Pattern, string Replacement)[] Feminine =
    {
        (new Regex(@"\bs'il\b"), "si elle"),
        (new Regex(@"\bqu'il\b"), "qu'elle"),
        (new Regex(@"\bIl\b"), "Elle"),
        (new Regex(@"\bil\b"), "elle"),
        (new Regex(@"\bde lui\b"), "d'elle"),
        (new Regex(@"\b(contre|avec|pour|sans|chez|à) lui\b"), "$1 elle"),
        (new Regex(@"-le\b"), "-la"),
        (new Regex(@"\b([Nn]e) le\b"), "$1 la"),
        (new Regex(@"\b(pour|de|à) le (\w+er)\b"), "$1 la $2"),
        (new Regex(@"\bblessé\b"), "blessée"),
    };

    public static string Adapt(string text, bool female)
    {
        if (!female) return text;
        foreach (var (pattern, replacement) in Feminine) text = pattern.Replace(text, replacement);
        return text;
    }
}

/// <summary>One JSON object of a seed file (Excel sheet row or generated record), typed accessors per §5.2.</summary>
internal sealed class SeedRow
{
    private readonly JsonElement _e;
    public SeedRow(JsonElement e) => _e = e;
    public JsonElement Element => _e;

    /// <summary>Trimmed text, empty → null. Numbers are returned as their JSON text.</summary>
    public string? Str(string key)
    {
        if (!_e.TryGetProperty(key, out var v)) return null;
        var s = v.ValueKind switch
        {
            JsonValueKind.String => v.GetString(),
            JsonValueKind.Number => v.GetRawText(),
            JsonValueKind.True => "true",
            JsonValueKind.False => "false",
            _ => null,
        };
        s = s?.Trim();
        return string.IsNullOrEmpty(s) ? null : s;
    }

    public string Req(string key) => Str(key) ?? throw new InvalidDataException($"Seed: champ obligatoire « {key} » manquant");

    public int? Int(string key)
    {
        var s = Str(key);
        if (s is null) return null;
        if (int.TryParse(s, NumberStyles.Integer, CultureInfo.InvariantCulture, out var i)) return i;
        return double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out var d) ? (int)Math.Round(d) : null;
    }

    public double? Dbl(string key)
    {
        var s = Str(key);
        return s is not null && double.TryParse(s.Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out var d) ? d : null;
    }

    public DateOnly? Date(string key)
    {
        var s = Str(key);
        return s is not null && DateOnly.TryParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d : null;
    }

    public TimeOnly? Time(string key)
    {
        var s = Str(key);
        return s is not null && TimeOnly.TryParseExact(s, new[] { "HH:mm", "H:mm", "HH:mm:ss" }, CultureInfo.InvariantCulture, DateTimeStyles.None, out var t) ? t : null;
    }

    /// <summary>OUI / NON (also JSON booleans) → bool, anything else → null.</summary>
    public bool? Bool(string key) => Str(key)?.ToUpperInvariant() switch
    {
        "OUI" or "TRUE" => true,
        "NON" or "FALSE" => false,
        _ => null,
    };
}

/// <summary>JSON helpers for the seed files.</summary>
internal static class SeedJson
{
    public static JsonElement ReadObject(string path)
    {
        using var doc = JsonDocument.Parse(File.ReadAllBytes(path));
        return doc.RootElement.Clone();
    }

    public static List<SeedRow> ReadRows(string path) => Rows(ReadObject(path));

    public static List<SeedRow> Rows(JsonElement array) =>
        array.ValueKind == JsonValueKind.Array ? array.EnumerateArray().Select(e => new SeedRow(e)).ToList() : new List<SeedRow>();

    /// <summary><c>root[family][code]</c>, or default when absent.</summary>
    public static JsonElement Entry(JsonElement root, string family, string? code) =>
        code is not null && root.ValueKind == JsonValueKind.Object
        && root.TryGetProperty(family, out var f) && f.ValueKind == JsonValueKind.Object
        && f.TryGetProperty(code, out var e) ? e : default;

    /// <summary><c>obj[code]</c>, or default when absent.</summary>
    public static JsonElement Entry(JsonElement obj, string? code) =>
        code is not null && obj.ValueKind == JsonValueKind.Object && obj.TryGetProperty(code, out var e) ? e : default;

    public static string? Str(JsonElement e, string key) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String
            ? (string.IsNullOrWhiteSpace(v.GetString()) ? null : v.GetString())
            : null;

    public static bool Bool(JsonElement e, string key) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.True;

    public static bool? NBool(JsonElement e, string key) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(key, out var v) && v.ValueKind is JsonValueKind.True or JsonValueKind.False
            ? v.GetBoolean()
            : null;

    public static double? Dbl(JsonElement e, string key) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetDouble() : null;

    public static int? Int(JsonElement e, string key) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetInt32() : null;

    /// <summary>A JSON string array joined with ';' (null when absent or empty).</summary>
    public static string? JoinedArray(JsonElement e, string key)
    {
        if (e.ValueKind != JsonValueKind.Object || !e.TryGetProperty(key, out var v) || v.ValueKind != JsonValueKind.Array) return null;
        var items = v.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString()!).ToList();
        return items.Count == 0 ? null : string.Join(';', items);
    }

    /// <summary>Splits a ';'-joined list into trimmed, non-empty items.</summary>
    public static List<string> Split(string? joined) =>
        string.IsNullOrWhiteSpace(joined)
            ? new List<string>()
            : joined.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
}
