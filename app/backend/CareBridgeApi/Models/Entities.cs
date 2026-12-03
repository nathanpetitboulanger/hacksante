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

    [Required]
    [StringLength(100)]
    public string LastName { get; set; } = string.Empty;

    [Required]
    [Column(TypeName = "date")]
    public DateTime DateOfBirth { get; set; }

    [StringLength(500)]
    public string? PhotoUrl { get; set; }

    [Required]
    [StringLength(250)]
    public string CommunicationType { get; set; } = string.Empty;

    public string? DevelopmentalNotes { get; set; }

    public string? KnownConditions { get; set; }

    [StringLength(500)]
    public string? KnownTriggersSummary { get; set; }

    [Required]
    [StringLength(200)]
    public string EmergencyContactRef { get; set; } = string.Empty;

    [StringLength(100)]
    public string? CarePlanReference { get; set; }

    public bool IsActive { get; set; } = true;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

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

    [Required]
    public int DurationMinutes { get; set; }

    [Required]
    [StringLength(20)]
    public string Severity { get; set; } = "Medium";

    public string? Description { get; set; }

    [StringLength(100)]
    public string? RecordedByRole { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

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
    [Column(TypeName = "decimal(3,2)")]
    public decimal EffectivenessScore { get; set; }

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

    [Column(TypeName = "date")]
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
