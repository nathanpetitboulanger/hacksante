// ============================================================================
// CareBridge Support - Frontend Models
// Colleague's DTOs, mirror of CareBridgeApi/DTOs/Dtos.cs (legacy CRUD routes)
// ============================================================================

export type SeverityLevel = 'Low' | 'Medium' | 'High';
export type OutcomeStatus = 'Successful' | 'Partially Successful' | 'Ineffective' | 'Adverse';
export type InstructionType = 'DO' | 'DONT';
export type InstructionSource = 'Clinical Care Plan' | 'Specialist' | 'Parent / Carer';
export type InstructionPriority = 'Critical' | 'High' | 'Standard';

export interface BehaviourTypeDto {
  behaviourTypeId: number;
  behaviourName: string;
  category: string;
  baseSafetyWeight: number;
  description?: string;
}

export interface InterventionDto {
  interventionId: number;
  interventionName: string;
  category?: string;
  description?: string;
}

export interface OutcomeDto {
  outcomeId: number;
  outcomeName: string;
  effectivenessScore: number;
}

export interface InterventionAttemptDto {
  incidentInterventionId: number;
  interventionId: number;
  interventionName: string;
  outcomeId: number;
  outcomeName: string;
  wasSustained: boolean;
}

export interface IncidentDto {
  incidentId: number;
  incidentCode: string;
  childId: string;
  incidentDate: string;
  displayDate: string;
  context: string;
  durationMinutes?: number;
  severity: SeverityLevel;
  description?: string;
  behaviours: string[];
  primaryTrigger?: string | null;
  triggerConfirmed: boolean;
  interventions: InterventionAttemptDto[];
}

export interface IncidentCreateDto {
  incidentCode?: string;
  childId: string;
  incidentDate: string;
  context: string;
  durationMinutes?: number;
  severity: SeverityLevel;
  description?: string;
  behaviourNames: string[];
  trigger?: string | null;
  triggerConfirmed: boolean;
  interventionName?: string | null;
  outcomeName?: string | null;
  interventionId?: number;
  outcomeId?: number;
}

export interface ChildProfileDto {
  childId: string;
  firstName: string;
  lastName?: string;
  dateOfBirth?: string;
  photoUrl?: string | null;
  communicationType?: string;
  developmentalNotes?: string | null;
  knownConditions?: string | null;
  knownTriggersSummary?: string | null;
  emergencyContactRef?: string;
  carePlanReference?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  age: number;
  knownTriggers: string[];
}

export interface ChildProfileCreateDto {
  childId?: string;
  firstName: string;
  lastName?: string;
  dateOfBirth?: string;
  photoUrl?: string;
  communicationType?: string;
  developmentalNotes?: string;
  knownConditions?: string;
  knownTriggersSummary?: string;
  emergencyContactRef?: string;
  carePlanReference?: string;
  isActive: boolean;
}

export interface SupportInstructionDto {
  instructionId: number;
  childId: string;
  instructionType: InstructionType;
  instructionText: string;
  priority: InstructionPriority;
  source: string;
  validatedBy?: string;
  lastReviewedAt?: string | null;
  lastReviewedDisplay: string;
}

export interface SupportInstructionCreateDto {
  childId: string;
  instructionType: InstructionType;
  instructionText: string;
  priority: InstructionPriority;
  source: string;
  validatedBy?: string;
  lastReviewedAt?: string;
}

export interface ObservationDto {
  observationId: number;
  childId: string;
  observedState: string;
  environmentContext: string;
  isImmediateDanger: boolean;
  recommendedGuidance?: string;
  recordedAt: string;
  recordedAtDisplay: string;
}

export interface ObservationCreateDto {
  childId: string;
  observedState: string;
  environmentContext: string;
  isImmediateDanger: boolean;
  recommendedGuidance?: string;
}

export interface RankedBehaviourDto {
  name: string;
  count: number;
  highSeverityCount: number;
  recentCount: number;
  priorityScore: number;
  safetyAlert: boolean;
}

export interface RankedInterventionDto {
  name: string;
  attempts: number;
  successes: number;
  partialSuccesses: number;
  adverseCount: number;
  successRate: number;
  bestForContext: string;
}

// Full aggregate view returned by GET /api/ChildProfiles/{id}/detail
export interface ChildProfileDetailDto extends ChildProfileDto {
  incidents: IncidentDto[];
  instructions: SupportInstructionDto[];
  observations: ObservationDto[];
  rankedBehaviours: RankedBehaviourDto[];
  rankedInterventions: RankedInterventionDto[];
}
