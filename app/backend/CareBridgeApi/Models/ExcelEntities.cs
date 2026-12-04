using System.ComponentModel.DataAnnotations;

namespace CareBridgeApi.Models;

// ============================================================================
// Tables loaded from the hackathon Excel (spec §5.3). One property per Excel
// column, English names; the French column name is in the trailing comment.
// All workbook cells are text: ExcelSeeder parses ints, dates, times, OUI/NON.
// ============================================================================

/// <summary>Sheet `unites` (5 rows).</summary>
public class Unit
{
    [Key, StringLength(20)] public string UnitId { get; set; } = string.Empty;   // id_unite
    [StringLength(100)] public string Name { get; set; } = string.Empty;          // nom
    [StringLength(40)] public string? Type { get; set; }                          // type
    public int? AgeMin { get; set; }                                              // age_min
    public int? AgeMax { get; set; }                                              // age_max
    public int? Capacity { get; set; }                                            // capacite
    public int? SimulatedHeadcount { get; set; }                                  // effectif_simule
    public string? Rhythm { get; set; }                                           // rythme
    public string? Particularities { get; set; }                                  // particularites
}

/// <summary>Sheet `lieux` (13 rows) + generated plain label, icon and site-plan geometry (§5.5).</summary>
public class Place
{
    [Key, StringLength(10)] public string PlaceId { get; set; } = string.Empty;   // lieu_id
    [StringLength(150)] public string Label { get; set; } = string.Empty;         // libelle
    [StringLength(20)] public string? SpaceType { get; set; }                     // type_espace
    public string? Characteristics { get; set; }                                  // caracteristiques

    // generated (vocab-fr.json LIEU, site-plan.json)
    [StringLength(150)] public string? LabelSimple { get; set; }
    [StringLength(40)] public string? Icon { get; set; }
    public double? PlanX { get; set; }
    public double? PlanY { get; set; }
    public double? PlanW { get; set; }
    public double? PlanH { get; set; }
    public bool Outdoor { get; set; }
}

/// <summary>Sheet `rythme_hebdomadaire` (166 rows): typical schedule per unit, weekday and slot.</summary>
public class WeeklyRhythm
{
    [Key] public int Id { get; set; }
    [StringLength(20)] public string UnitId { get; set; } = string.Empty;         // id_unite
    [StringLength(3)] public string Day { get; set; } = string.Empty;             // jour (LUN…VEN)
    [StringLength(4)] public string Slot { get; set; } = string.Empty;            // creneau (S1…S9)
    [StringLength(150)] public string? Label { get; set; }                        // libelle
    public TimeOnly? Start { get; set; }                                          // debut
    public TimeOnly? End { get; set; }                                            // fin
    [StringLength(150)] public string? ActivityType { get; set; }                 // activite_type
    public int? ReferenceGroupSize { get; set; }                                  // taille_groupe_reference
    public int? StaffPlanned { get; set; }                                        // effectif_theorique
    public double? ChildrenPerAdult { get; set; }                                 // ratio_jeunes_par_adulte
}

/// <summary>Sheet `equipe` (51 rows): fictional staff.</summary>
public class StaffMember
{
    [Key, StringLength(20)] public string StaffId { get; set; } = string.Empty;   // id_pro
    [StringLength(100)] public string FirstName { get; set; } = string.Empty;     // prenom_fictif
    [StringLength(1)] public string? Gender { get; set; }                         // genre (M / F)
    [StringLength(20)] public string? Role { get; set; }                          // role (ES, ME, …)
    [StringLength(20)] public string? Unit { get; set; }                          // unite_affectation
    [StringLength(20)] public string? ContractStatus { get; set; }                // statut (CDI, CDD, INTERIM)
    public int? SeniorityMonths { get; set; }                                     // anciennete_mois
    public bool? DeescalationTrained { get; set; }                                // formation_desescalade
    [StringLength(20)] public string? WorkTime { get; set; }                      // temps_travail
}

/// <summary>Sheet `calendrier` (217 rows): open/closed days of the school year.</summary>
public class CalendarDay
{
    [Key] public DateOnly Date { get; set; }                                      // date
    [StringLength(10)] public string? Weekday { get; set; }                       // jour_semaine
    [StringLength(10)] public string Status { get; set; } = "OUVERT";             // statut (OUVERT / FERME)
    [StringLength(150)] public string? Reason { get; set; }                       // motif
    public bool PostHoliday { get; set; }                                         // post_vacances_7j
}

/// <summary>
/// Sheet `codes` (88 rows), joined with the generated <c>vocab-fr.json</c> wording.
/// Named <c>CodeEntry</c> because C# forbids a member named like its type; table name is <c>Codes</c>.
/// </summary>
public class CodeEntry
{
    [Key, StringLength(60)] public string Code { get; set; } = string.Empty;      // code
    [StringLength(40)] public string Family { get; set; } = string.Empty;         // famille
    [StringLength(250)] public string Label { get; set; } = string.Empty;         // libelle (expert vocabulary)

    // generated (vocab-fr.json)
    [StringLength(250)] public string? LabelSimple { get; set; }                  // novice vocabulary
    [StringLength(100)] public string? Short { get; set; }
    [StringLength(40)] public string? Icon { get; set; }
    [StringLength(20)] public string? Tone { get; set; }                          // calm | watch | tension | danger | neutral
    [StringLength(250)] public string? Action { get; set; }                       // instruction sentence
    [StringLength(250)] public string? Say { get; set; }                          // sentence to say to the child
    [StringLength(10)] public string? Polarity { get; set; }                      // do | avoid
    [StringLength(250)] public string? Tags { get; set; }                         // ';'-joined
    [StringLength(40)] public string? Topic { get; set; }                         // forum topic id
    public bool PlanB { get; set; }
    public bool SelfHarm { get; set; }
    public bool ExpertOnly { get; set; }
}

/// <summary>Sheet `evenements` (472 rows): life and establishment events.</summary>
public class LifeEvent
{
    [Key, StringLength(20)] public string EventId { get; set; } = string.Empty;   // id_evenement
    public DateOnly Date { get; set; }                                            // date
    [StringLength(20)] public string Scope { get; set; } = string.Empty;          // portee (INDIVIDUEL / UNITE / ETABLISSEMENT)
    [StringLength(20)] public string? ChildId { get; set; }                       // id_jeune
    [StringLength(20)] public string? UnitId { get; set; }                        // id_unite
    [StringLength(60)] public string Type { get; set; } = string.Empty;           // type_evenement
    [StringLength(20)] public string? Outcome { get; set; }                       // issue
    public string? Description { get; set; }                                      // description
    [StringLength(20)] public string Source { get; set; } = "EXCEL";
}
