using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace CareBridgeApi.Models;

// ============================================================================
// 1. ChildProfiles - Core identity
// ============================================================================
public class ChildProfile
{
    [Key]
    [StringLength(20)]
    public string ChildId { get; set; } = string.Empty;

    [Required]
    [StringLength(100)]
    public string FirstName { get; set; } = string.Empty;

    [StringLength(100)]
    public string? LastName { get; set; }

    public DateTime? DateOfBirth { get; set; }

    [StringLength(500)]
    public string? PhotoUrl { get; set; }

    [StringLength(250)]
    public string? CommunicationType { get; set; }

    public string? DevelopmentalNotes { get; set; }

    public string? KnownConditions { get; set; }

    [StringLength(500)]
    public string? KnownTriggersSummary { get; set; }

    [StringLength(200)]
    public string? EmergencyContactRef { get; set; }

    [StringLength(100)]
    public string? CarePlanReference { get; set; }

    public bool IsActive { get; set; } = true;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    // ---- Excel `jeunes` columns (spec §5.3). Mapped onto the fields above:
    // id_jeune → ChildId, prenom_fictif → FirstName, diagnostics_poses → KnownConditions,
    // diagnostic_fonctionnel → DevelopmentalNotes, labels of declencheurs_connus → KnownTriggersSummary.
    // Code lists keep the original ';'-joined string.
    [StringLength(1)] public string? Sex { get; set; }                      // sexe (G / F)
    public int? BirthYear { get; set; }                                     // annee_naissance
    public int? AgeAtStart { get; set; }                                    // age_au_01_09_2025
    public DateOnly? AdmissionDate { get; set; }                            // date_admission
    public int? SeniorityMonthsAtStart { get; set; }                        // anciennete_mois_au_01_09_2025
    [StringLength(40)] public string? CareMode { get; set; }                // modalite_accueil
    [StringLength(40)] public string? PresenceDays { get; set; }            // jours_presence (;)
    [StringLength(40)] public string? BoardingNights { get; set; }          // nuits_internat (;)
    [StringLength(20)] public string? UnitId { get; set; }                  // id_unite → Units
    [StringLength(20)] public string? TeachingGroup { get; set; }           // groupe_ue
    [StringLength(40)] public string? HomeSector { get; set; }              // secteur_domicile
    public int? TravelMinutes { get; set; }                                 // temps_trajet_min
    [StringLength(40)] public string? AseStatus { get; set; }               // statut_ase
    public int? LivingPlaceChanges { get; set; }                            // nb_changements_lieu_vie
    public string? FamilyContext { get; set; }                              // contexte_familial
    [StringLength(100)] public string? Siblings { get; set; }               // fratrie
    public string? DocumentedHistory { get; set; }                          // antecedents_documentes
    public string? DiagnosticHypotheses { get; set; }                       // hypotheses_diagnostiques
    public bool? Medication { get; set; }                                   // traitement_medicamenteux (OUI / NON)
    [StringLength(60)] public string? ExternalCare { get; set; }            // suivi_soins_externes
    [StringLength(60)] public string? Schooling { get; set; }               // scolarite
    [StringLength(40)] public string? SchoolLevel { get; set; }             // niveau_scolaire
    public bool? AssessmentDone { get; set; }                               // bilan_realise (OUI / NON)
    public string? Needs { get; set; }                                      // besoins (';' separated sentences)
    public string? Fragilities { get; set; }                                // fragilites
    public string? ProtectiveFactors { get; set; }                          // facteurs_protecteurs
    [StringLength(500)] public string? KnownTriggerCodes { get; set; }      // declencheurs_connus (;)
    [StringLength(500)] public string? KnownSignCodes { get; set; }         // signes_precurseurs_connus (;)
    [StringLength(500)] public string? KnownHelpCodes { get; set; }         // strategies_efficaces_connues (;)
    [StringLength(500)] public string? KnownAvoidCodes { get; set; }        // strategies_a_eviter_connues (;)
    public DateOnly? CrisisPlanUpdatedOn { get; set; }                      // date_maj_plan_de_crise
    [StringLength(20)] public string? ReferentId { get; set; }              // id_referent → StaffMembers
    public DateOnly? FileUpdatedOn { get; set; }                            // date_derniere_maj_dossier

    // ---- App columns (generated, spec §5.6 G11)
    [StringLength(20)] public string Source { get; set; } = "EXCEL";
    [StringLength(40)] public string? ImageRightsStatus { get; set; }       // e.g. "SIGNE"
    public DateOnly? StayContractEndOn { get; set; }

    // Navigation properties
    public ICollection<Incident> Incidents { get; set; } = new List<Incident>();
    public ICollection<ChildSupportInstruction> SupportInstructions { get; set; } = new List<ChildSupportInstruction>();
    public ICollection<CurrentObservation> Observations { get; set; } = new List<CurrentObservation>();
    public ICollection<ChildInterventionPreference> InterventionPreferences { get; set; } = new List<ChildInterventionPreference>();
}

// ============================================================================
// 2. BehaviourTypes - Catalogue
// ============================================================================
public class BehaviourType
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int BehaviourTypeId { get; set; }

    [Required]
    [StringLength(100)]
    public string BehaviourName { get; set; } = string.Empty;

    [Required]
    [StringLength(50)]
    public string Category { get; set; } = string.Empty;

    public int BaseSafetyWeight { get; set; } = 1;

    /// <summary>Excel code (TYPE_VIOLENCE family, e.g. VIO_SOI).</summary>
    [StringLength(60)]
    public string? Code { get; set; }

    [StringLength(500)]
    public string? Description { get; set; }

    public bool IsActive { get; set; } = true;

    public ICollection<IncidentBehaviour> IncidentBehaviours { get; set; } = new List<IncidentBehaviour>();
}

// ============================================================================
// 3. Incidents - Historical incident records per child
// ============================================================================
public class Incident
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int IncidentId { get; set; }

    [Required]
    [StringLength(20)]
    public string IncidentCode { get; set; } = string.Empty;

    [Required]
    [StringLength(20)]
    public string ChildId { get; set; } = string.Empty;

    [ForeignKey("ChildId")]
    public ChildProfile? Child { get; set; }

    [Required]
    public DateTime IncidentDate { get; set; }

    [Required]
    [StringLength(100)]
    public string Context { get; set; } = string.Empty;

    public int? DurationMinutes { get; set; }

    [Required]
    [StringLength(20)]
    public string Severity { get; set; } = "Medium";

    public string? Description { get; set; }

    [StringLength(100)]
    public string? RecordedByRole { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // ---- Excel `incidents` columns (spec §5.3). Mapped onto the fields above:
    // id_incident → IncidentCode, date + heure → IncidentDate, activite_en_cours → Context,
    // duree_crise_min → DurationMinutes, gravite → Severity (and Gravity), recit_libre → Description,
    // role_premier_intervenant → RecordedByRole. Code lists keep the original ';'-joined string.
    [StringLength(10)] public string? Weekday { get; set; }                 // jour_semaine (lundi…)
    [StringLength(7)] public string? Month { get; set; }                    // mois (yyyy-MM)
    [StringLength(20)] public string? UnitId { get; set; }                  // id_unite_jeune
    [StringLength(4)] public string? Slot { get; set; }                     // creneau (S1…S9)
    [StringLength(10)] public string? PlaceId { get; set; }                 // lieu_id → Places
    public int? GroupSize { get; set; }                                     // nb_jeunes_dans_groupe
    public int? StaffPlanned { get; set; }                                  // effectif_theorique
    public int? StaffPresent { get; set; }                                  // effectif_present
    [StringLength(20)] public string? ResponderId { get; set; }             // id_pro_premier_intervenant → StaffMembers
    public bool? ResponderKnowsChild { get; set; }                          // pro_connait_jeune
    [StringLength(60)] public string? TriggerCode { get; set; }             // declencheur_identifie_equipe (NON_IDENTIFIE kept)
    [StringLength(500)] public string? SignCodes { get; set; }              // signes_precurseurs_observes (;)
    public int? SignsToActMinutes { get; set; }                             // delai_signes_acte_min
    public bool? DeescalationAttempted { get; set; }                        // desescalade_tentee
    [StringLength(500)] public string? StrategyCodes { get; set; }          // techniques_desescalade (;)
    [StringLength(40)] public string? Outcome { get; set; }                 // evolution
    [StringLength(40)] public string? ViolenceType { get; set; }            // type_violence_principal
    [StringLength(20)] public string? Target { get; set; }                  // cible
    public bool? ActingOut { get; set; }                                    // passage_a_lacte
    [StringLength(500)] public string? ContainmentCodes { get; set; }       // contenance_mesures (;)
    public bool? PhysicalContainment { get; set; }                          // recours_contenance_physique
    public int? PhysicalContainmentMinutes { get; set; }                    // duree_contenance_physique_min
    public int? Gravity { get; set; }                                       // gravite (0…3)
    [StringLength(20)] public string? ChildInjury { get; set; }             // blessure_jeune
    [StringLength(20)] public string? PeerInjury { get; set; }              // blessure_pair
    [StringLength(20)] public string? StaffInjury { get; set; }             // blessure_professionnel
    [StringLength(20)] public string? PropertyDamage { get; set; }          // degats_materiels
    [StringLength(30)] public string? Care { get; set; }                    // soins
    [StringLength(40)] public string? ExternalIntervention { get; set; }    // intervention_exterieure
    public bool? TeamDebrief { get; set; }                                  // debriefing_equipe
    public int? TeamDebriefDelayDays { get; set; }                          // delai_debriefing_equipe_j
    public bool? ChildDebrief { get; set; }                                 // debriefing_jeune
    public int? ChildDebriefDelayDays { get; set; }                         // delai_debriefing_jeune_j
    [StringLength(60)] public string? ManagerDecision { get; set; }         // decision_cadre
    public bool? FamilyInformed { get; set; }                               // famille_informee
    public bool? AseInformed { get; set; }                                  // ase_informee
    public bool? IncidentReportFiled { get; set; }                          // fei_remplie
    [StringLength(20)] public string? PreviousIncidentCode { get; set; }    // incident_precedent_id
    public string? ChildWords { get; set; }                                 // parole_du_jeune_debrief

    // ---- App columns
    /// <summary>EXCEL (dataset), FAMILLE (generated home episodes, §5.6 G6) or APP (created live).</summary>
    [StringLength(20)] public string Source { get; set; } = "EXCEL";
    /// <summary>Free place label for episodes outside the DITEP ("Maison", "Supermarché").</summary>
    [StringLength(100)] public string? PlaceLabel { get; set; }
    /// <summary>First responder when not an Excel staff member (family episodes: "Nadia (sa maman)").</summary>
    [StringLength(100)] public string? ResponderLabel { get; set; }
    public double? Lat { get; set; }
    public double? Lng { get; set; }
    public int? CrisisSessionId { get; set; }
    /// <summary>Referent review of an episode noted in the app (P1-4): first name of the reviewer, when, corrected or not.</summary>
    [StringLength(100)] public string? ReviewedBy { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public bool ReviewCorrected { get; set; }

    // Navigation
    public ICollection<IncidentBehaviour> IncidentBehaviours { get; set; } = new List<IncidentBehaviour>();
    public ICollection<IncidentTrigger> IncidentTriggers { get; set; } = new List<IncidentTrigger>();
    public ICollection<IncidentIntervention> IncidentInterventions { get; set; } = new List<IncidentIntervention>();
}

// ============================================================================
// 4. IncidentBehaviours - Junction M:M
// ============================================================================
public class IncidentBehaviour
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int IncidentBehaviourId { get; set; }

    [Required]
    public int IncidentId { get; set; }

    [ForeignKey("IncidentId")]
    public Incident? Incident { get; set; }

    [Required]
    public int BehaviourTypeId { get; set; }

    [ForeignKey("BehaviourTypeId")]
    public BehaviourType? BehaviourType { get; set; }

    [StringLength(250)]
    public string? IntensityNotes { get; set; }
}

// ============================================================================
// 5. IncidentTriggers
// ============================================================================
public class IncidentTrigger
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int IncidentTriggerId { get; set; }

    [Required]
    public int IncidentId { get; set; }

    [ForeignKey("IncidentId")]
    public Incident? Incident { get; set; }

    [Required]
    [StringLength(150)]
    public string TriggerName { get; set; } = string.Empty;

    public bool IsConfirmed { get; set; } = false;

    [Required]
    [StringLength(20)]
    public string ConfidenceLevel { get; set; } = "Suspected";
}

// ============================================================================
// 6. Interventions - Catalogue
// ============================================================================
public class Intervention
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int InterventionId { get; set; }

    [Required]
    [StringLength(150)]
    public string InterventionName { get; set; } = string.Empty;

    [StringLength(100)]
    public string? Category { get; set; }

    [StringLength(500)]
    public string? Description { get; set; }

    public bool IsActive { get; set; } = true;

    /// <summary>Excel code (DESESCALADE or CONTENANCE family, e.g. STR_ANTICIPATION_VISUELLE).</summary>
    [StringLength(60)]
    public string? Code { get; set; }

    public ICollection<IncidentIntervention> IncidentInterventions { get; set; } = new List<IncidentIntervention>();
    public ICollection<ChildInterventionPreference> ChildPreferences { get; set; } = new List<ChildInterventionPreference>();
}

// ============================================================================
// 7. InterventionOutcomes - Lookup
// ============================================================================
public class InterventionOutcome
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int OutcomeId { get; set; }

    [Required]
    [StringLength(50)]
    public string OutcomeName { get; set; } = string.Empty;

    [Required]
    public double EffectivenessScore { get; set; }

    public ICollection<IncidentIntervention> IncidentInterventions { get; set; } = new List<IncidentIntervention>();
}

// ============================================================================
// 8. IncidentInterventions - Strategies attempted during incident
// ============================================================================
public class IncidentIntervention
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int IncidentInterventionId { get; set; }

    [Required]
    public int IncidentId { get; set; }

    [ForeignKey("IncidentId")]
    public Incident? Incident { get; set; }

    [Required]
    public int InterventionId { get; set; }

    [ForeignKey("InterventionId")]
    public Intervention? Intervention { get; set; }

    [Required]
    public int OutcomeId { get; set; }

    [ForeignKey("OutcomeId")]
    public InterventionOutcome? Outcome { get; set; }

    public bool WasSustained { get; set; } = true;

    [StringLength(500)]
    public string? Notes { get; set; }
}

// ============================================================================
// 9. ChildInterventionPreferences
// ============================================================================
public class ChildInterventionPreference
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int PreferenceId { get; set; }

    [Required]
    [StringLength(20)]
    public string ChildId { get; set; } = string.Empty;

    [ForeignKey("ChildId")]
    public ChildProfile? Child { get; set; }

    [Required]
    public int InterventionId { get; set; }

    [ForeignKey("InterventionId")]
    public Intervention? Intervention { get; set; }

    [StringLength(100)]
    public string? PreferredContext { get; set; }

    [StringLength(150)]
    public string? ValidatedBy { get; set; }

    [StringLength(500)]
    public string? Notes { get; set; }

    public bool IsActive { get; set; } = true;
}

// ============================================================================
// 10. ChildSupportInstructions - DOs & DON'Ts
// ============================================================================
public class ChildSupportInstruction
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int InstructionId { get; set; }

    [Required]
    [StringLength(20)]
    public string ChildId { get; set; } = string.Empty;

    [ForeignKey("ChildId")]
    public ChildProfile? Child { get; set; }

    [Required]
    [StringLength(10)]
    public string InstructionType { get; set; } = "DO";

    [Required]
    [StringLength(500)]
    public string InstructionText { get; set; } = string.Empty;

    public int? RelatedBehaviourTypeId { get; set; }

    [ForeignKey("RelatedBehaviourTypeId")]
    public BehaviourType? RelatedBehaviourType { get; set; }

    [Required]
    [StringLength(20)]
    public string Priority { get; set; } = "Standard";

    [Required]
    [StringLength(100)]
    public string Source { get; set; } = string.Empty;

    [StringLength(150)]
    public string? ValidatedBy { get; set; }

    public DateTime? LastReviewedAt { get; set; }

    public bool IsActive { get; set; } = true;
}

// ============================================================================
// 11. CurrentObservations - Real-time quick assessments
// ============================================================================
public class CurrentObservation
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int ObservationId { get; set; }

    [Required]
    [StringLength(20)]
    public string ChildId { get; set; } = string.Empty;

    [ForeignKey("ChildId")]
    public ChildProfile? Child { get; set; }

    [Required]
    [StringLength(100)]
    public string ObservedState { get; set; } = string.Empty;

    [Required]
    [StringLength(100)]
    public string EnvironmentContext { get; set; } = string.Empty;

    public bool IsImmediateDanger { get; set; } = false;

    public string? RecommendedGuidance { get; set; }

    public DateTime RecordedAt { get; set; } = DateTime.UtcNow;
}
