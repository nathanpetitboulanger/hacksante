using System.Text.Json.Serialization;

namespace CareBridgeApi.DTOs;

// ============================================================================
// Child Profile DTOs
// ============================================================================
public class ChildProfileDto
{
    public string ChildId { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public DateTime DateOfBirth { get; set; }
    public string? PhotoUrl { get; set; }
    public string CommunicationType { get; set; } = string.Empty;
    public string? DevelopmentalNotes { get; set; }
    public string? KnownConditions { get; set; }
    public string? KnownTriggersSummary { get; set; }
    public string EmergencyContactRef { get; set; } = string.Empty;
    public string? CarePlanReference { get; set; }
    public bool IsActive { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    public int Age => DateOfBirth == default ? 0 : (int)((DateTime.UtcNow - DateOfBirth).TotalDays / 365.25);

    public List<string> KnownTriggers =>
        string.IsNullOrWhiteSpace(KnownTriggersSummary)
            ? new List<string>()
            : KnownTriggersSummary.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
}

public class ChildProfileCreateDto
{
    public string? ChildId { get; set; }
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public DateTime DateOfBirth { get; set; }
    public string? PhotoUrl { get; set; }
    public string CommunicationType { get; set; } = string.Empty;
    public string? DevelopmentalNotes { get; set; }
    public string? KnownConditions { get; set; }
    public string? KnownTriggersSummary { get; set; }
    public string EmergencyContactRef { get; set; } = string.Empty;
    public string? CarePlanReference { get; set; }
    public bool IsActive { get; set; } = true;
}

// ============================================================================
// Behaviour Type DTO
// ============================================================================
public class BehaviourTypeDto
{
    public int BehaviourTypeId { get; set; }
    public string BehaviourName { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public int BaseSafetyWeight { get; set; }
    public string? Description { get; set; }
}

// ============================================================================
// Intervention DTO
// ============================================================================
public class InterventionDto
{
    public int InterventionId { get; set; }
    public string InterventionName { get; set; } = string.Empty;
    public string? Category { get; set; }
    public string? Description { get; set; }
}

// ============================================================================
// Outcome DTO
// ============================================================================
public class OutcomeDto
{
    public int OutcomeId { get; set; }
    public string OutcomeName { get; set; } = string.Empty;
    public decimal EffectivenessScore { get; set; }
}

// ============================================================================
// Incident DTOs (with nested behaviours, triggers, interventions)
// ============================================================================
public class InterventionAttemptDto
{
    public int IncidentInterventionId { get; set; }
    public int InterventionId { get; set; }
    public string InterventionName { get; set; } = string.Empty;
    public int OutcomeId { get; set; }
    public string OutcomeName { get; set; } = string.Empty;
    public bool WasSustained { get; set; }
}

public class IncidentDto
{
    public int IncidentId { get; set; }
    public string IncidentCode { get; set; } = string.Empty;
    public string ChildId { get; set; } = string.Empty;
    public DateTime IncidentDate { get; set; }
    public string DisplayDate { get; set; } = string.Empty;
    public string Context { get; set; } = string.Empty;
    public int DurationMinutes { get; set; }
    public string Severity { get; set; } = "Medium";
    public string? Description { get; set; }
    public List<string> Behaviours { get; set; } = new();
    public string? PrimaryTrigger { get; set; }
    public bool TriggerConfirmed { get; set; }
    public List<InterventionAttemptDto> Interventions { get; set; } = new();
}

public class IncidentCreateDto
{
    public string? IncidentCode { get; set; }
    public string ChildId { get; set; } = string.Empty;
    public DateTime IncidentDate { get; set; }
    public string Context { get; set; } = string.Empty;
    public int DurationMinutes { get; set; }
    public string Severity { get; set; } = "Medium";
    public string? Description { get; set; }
    public List<string> BehaviourNames { get; set; } = new();
    public string? Trigger { get; set; }
    public bool TriggerConfirmed { get; set; }
    public int? InterventionId { get; set; }
    public int? OutcomeId { get; set; }
    public string? InterventionName { get; set; }
    public string? OutcomeName { get; set; }
}

// ============================================================================
// Support Instruction DTOs
// ============================================================================
public class SupportInstructionDto
{
    public int InstructionId { get; set; }
    public string ChildId { get; set; } = string.Empty;
    public string InstructionType { get; set; } = "DO";
    public string InstructionText { get; set; } = string.Empty;
    public string Priority { get; set; } = "Standard";
    public string Source { get; set; } = string.Empty;
    public string? ValidatedBy { get; set; }
    public DateTime? LastReviewedAt { get; set; }
    public string LastReviewedDisplay { get; set; } = string.Empty;
}

public class SupportInstructionCreateDto
{
    public string ChildId { get; set; } = string.Empty;
    public string InstructionType { get; set; } = "DO";
    public string InstructionText { get; set; } = string.Empty;
    public string Priority { get; set; } = "Standard";
    public string Source { get; set; } = string.Empty;
    public string? ValidatedBy { get; set; }
    public DateTime? LastReviewedAt { get; set; }
}

// ============================================================================
// Observation DTOs
// ============================================================================
public class ObservationDto
{
    public int ObservationId { get; set; }
    public string ChildId { get; set; } = string.Empty;
    public string ObservedState { get; set; } = string.Empty;
    public string EnvironmentContext { get; set; } = string.Empty;
    public bool IsImmediateDanger { get; set; }
    public string? RecommendedGuidance { get; set; }
    public DateTime RecordedAt { get; set; }
    public string RecordedAtDisplay { get; set; } = string.Empty;
}

public class ObservationCreateDto
{
    public string ChildId { get; set; } = string.Empty;
    public string ObservedState { get; set; } = string.Empty;
    public string EnvironmentContext { get; set; } = string.Empty;
    public bool IsImmediateDanger { get; set; }
    public string? RecommendedGuidance { get; set; }
}

// ============================================================================
// Analytics DTOs
// ============================================================================
public class RankedBehaviourDto
{
    public string Name { get; set; } = string.Empty;
    public int Count { get; set; }
    public int HighSeverityCount { get; set; }
    public int RecentCount { get; set; }
    public int PriorityScore { get; set; }
    public bool SafetyAlert { get; set; }
}

public class RankedInterventionDto
{
    public string Name { get; set; } = string.Empty;
    public int Attempts { get; set; }
    public int Successes { get; set; }
    public int PartialSuccesses { get; set; }
    public int AdverseCount { get; set; }
    public int SuccessRate { get; set; }
    public string BestForContext { get; set; } = "General";
}

// ============================================================================
// Aggregate child view DTO (full child profile with related data)
// ============================================================================
public class ChildProfileDetailDto : ChildProfileDto
{
    public List<IncidentDto> Incidents { get; set; } = new();
    public List<SupportInstructionDto> Instructions { get; set; } = new();
    public List<ObservationDto> Observations { get; set; } = new();
    public List<RankedBehaviourDto> RankedBehaviours { get; set; } = new();
    public List<RankedInterventionDto> RankedInterventions { get; set; } = new();
}
