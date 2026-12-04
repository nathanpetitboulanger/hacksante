// ============================================================================
// Relais API contract (spec §3.4). SOURCE OF TRUTH, mirrored by
// app/frontend/src/app/core/api/models.ts. Orchestrator-owned: do not edit
// without the orchestrator (spec §8.1 rule 1).
//
// Serialisation (Program.cs): camelCase properties, null values omitted
// (TS optional `x?:`), dictionary keys as-is, DateOnly → "yyyy-MM-dd",
// DateTime → "yyyy-MM-ddTHH:mm:ss" (naive local time), times of day → "HH:mm" strings.
// String "enums" list their allowed values in comments.
// Choices where §3.4 is vague: docs/api-contract-notes.md.
// ============================================================================

namespace CareBridgeApi.Contracts;

// ---------------------------------------------------------------------------
// Shared building blocks
// ---------------------------------------------------------------------------

/// <summary>TS `Code`: a code with its label already resolved to the caller's vocabulary (simple vs expert).</summary>
public class CodeDto
{
    public string Code { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string? Icon { get; set; }
}

/// <summary>TS `Code & { count, inFile? }` (insights byPlace / byTrigger / bySign / byType).</summary>
public class CodeCountDto : CodeDto
{
    public int Count { get; set; }
    /// <summary>Set for triggers and signs: is the code written in the child's file?</summary>
    public bool? InFile { get; set; }
}

/// <summary>TS `Code & { helped }` (episode strategies tried).</summary>
public class TriedCodeDto : CodeDto
{
    public bool Helped { get; set; }
}

/// <summary>TS `Code & { tone }` (episode outcome).</summary>
public class ToneCodeDto : CodeDto
{
    /// <summary>calm | watch | tension | danger | neutral</summary>
    public string Tone { get; set; } = "neutral";
}

/// <summary>A person to call (circle, referent, DITEP).</summary>
public class ContactDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Relation { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public bool NotifyOnCrisis { get; set; }
    public bool CallIfNoFeedback { get; set; }
    public int Order { get; set; }
}

/// <summary>Tip for today / tomorrow (spec §4.6).</summary>
public class TipDto
{
    public string Text { get; set; } = string.Empty;
    public string Why { get; set; } = string.Empty;
    public string Icon { get; set; } = string.Empty;
    public string? ActionCode { get; set; }
}

// ---------------------------------------------------------------------------
// Bootstrap and session
// ---------------------------------------------------------------------------

public class HealthDto
{
    /// <summary>"ok"</summary>
    public string Status { get; set; } = "ok";
    /// <summary>"ok" | "error"</summary>
    public string Db { get; set; } = "ok";
    public DateTime DemoNow { get; set; }
    public HealthCountsDto Counts { get; set; } = new();
}

public class HealthCountsDto
{
    public int Children { get; set; }
    public int Incidents { get; set; }
    public int Events { get; set; }
    public int Staff { get; set; }
    public int Places { get; set; }
    public int Units { get; set; }
    public int Rhythm { get; set; }
    public int CalendarDays { get; set; }
    public int Codes { get; set; }
    public int ForumPosts { get; set; }
}

public class MetaDto
{
    public string Brand { get; set; } = "Relais";
    public DateTime DemoNow { get; set; }
    public DateOnly Today { get; set; }
    public string DataNotice { get; set; } = string.Empty;
    public List<SlotDto> Slots { get; set; } = new();
    public List<PlaceDto> Places { get; set; } = new();
    public List<UnitDto> Units { get; set; } = new();
    /// <summary>Keyed by family: DECLENCHEUR, SIGNE_PRECURSEUR, DESESCALADE, CONTENANCE, TYPE_VIOLENCE, EVOLUTION,
    /// GRAVITE, INTERVENTION_EXTERIEURE, DECISION_CADRE (Excel `codes`) + TYPE_EVENEMENT, ROLE (vocab only).</summary>
    public Dictionary<string, List<CodeFullDto>> Codes { get; set; } = new();
    public List<ForumTopicDto> ForumTopics { get; set; } = new();
    /// <summary>Lines of the Excel LISEZMOI sheet ("À propos des données" in Réglages).</summary>
    public List<string> AboutData { get; set; } = new();
}

/// <summary>Full vocabulary entry: both labels, so the frontend can switch novice/expert live.</summary>
public class CodeFullDto
{
    public string Code { get; set; } = string.Empty;
    public string Family { get; set; } = string.Empty;
    /// <summary>Excel `libelle` (expert vocabulary).</summary>
    public string Label { get; set; } = string.Empty;
    /// <summary>Plain-language label (novice vocabulary).</summary>
    public string Simple { get; set; } = string.Empty;
    public string? Icon { get; set; }
    public string? Tone { get; set; }
    public string? Action { get; set; }
    public string? Say { get; set; }
    /// <summary>do | avoid (DESESCALADE only)</summary>
    public string? Polarity { get; set; }
    // extras from vocab-fr.json (not in §3.4, optional)
    public string? Short { get; set; }
    public List<string>? Tags { get; set; }
    public string? Topic { get; set; }
    public bool? PlanB { get; set; }
}

public class SlotDto
{
    /// <summary>"S1" … "S9"</summary>
    public string Id { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Simple { get; set; } = string.Empty;
    /// <summary>"HH:mm"</summary>
    public string Start { get; set; } = string.Empty;
    /// <summary>"HH:mm"</summary>
    public string End { get; set; } = string.Empty;
    public string Icon { get; set; } = string.Empty;
}

public class PlaceDto
{
    /// <summary>"L01" … "L13"</summary>
    public string Id { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Simple { get; set; } = string.Empty;
    public string? Icon { get; set; }
    /// <summary>COLLECTIF | TRANSIT | INDIVIDUEL | EXTERIEUR</summary>
    public string? SpaceType { get; set; }
    public string? Characteristics { get; set; }
    public bool Outdoor { get; set; }
}

public class UnitDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    /// <summary>ACCUEIL_DE_JOUR | ACCUEIL_DE_NUIT_SEQUENCE</summary>
    public string? Type { get; set; }
    public int? AgeMin { get; set; }
    public int? AgeMax { get; set; }
}

public class ForumTopicDto
{
    public string Id { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string? Icon { get; set; }
}

public class PersonaDto
{
    public string Id { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public string RoleLabel { get; set; } = string.Empty;
    public string? Tagline { get; set; }
    /// <summary>parent | transport | referent</summary>
    public string Audience { get; set; } = "parent";
    /// <summary>novice | expert</summary>
    public string TrainingLevel { get; set; } = "novice";
    public string AvatarSeed { get; set; } = string.Empty;
    public int ChildCount { get; set; }
    public string? Phone { get; set; }
}

public class DemoLoginRequest
{
    public string PersonaId { get; set; } = string.Empty;
}

public class SessionDto
{
    public PersonaDto Persona { get; set; } = new();
    public SettingsDto Settings { get; set; } = new();
    public List<ChildSummaryDto> Children { get; set; } = new();
    public string? DefaultChildId { get; set; }
}

public class SettingsDto
{
    /// <summary>novice | expert</summary>
    public string TrainingLevel { get; set; } = "novice";
    public bool LargeText { get; set; }
    public bool ReducedMotion { get; set; }
    public bool LegibleFont { get; set; }
    public ConsentsDto Consents { get; set; } = new();
}

public class ConsentsDto
{
    public bool Audio { get; set; }
    public bool Location { get; set; }
    public bool ShareCircle { get; set; }
    public bool ImageRights { get; set; }
}

// ---------------------------------------------------------------------------
// Children, understanding
// ---------------------------------------------------------------------------

public class ChildSummaryDto
{
    public string Id { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public int? Age { get; set; }
    /// <summary>G | F (Excel `sexe`)</summary>
    public string? Sex { get; set; }
    public string? UnitName { get; set; }
    public string AvatarSeed { get; set; } = string.Empty;
    /// <summary>calm | watch | tension</summary>
    public string TodayLevel { get; set; } = "calm";
    public string? TodayReason { get; set; }
    public int Episodes30d { get; set; }
    public DateOnly? LastEpisodeOn { get; set; }
}

/// <summary>Child profile (§5.4 mapping), audience-filtered: fields marked [restricted] are omitted (null) for transport.</summary>
public class ChildProfileDto
{
    public string Id { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public int? Age { get; set; }
    public string? Sex { get; set; }
    public int? BirthYear { get; set; }
    public string AvatarSeed { get; set; } = string.Empty;
    public string? UnitId { get; set; }
    public string? UnitName { get; set; }
    /// <summary>Excel modalite_accueil code + its plain label.</summary>
    public CodeDto? CareMode { get; set; }
    /// <summary>LUN … VEN</summary>
    public List<string> PresenceDays { get; set; } = new();
    public List<string> BoardingNights { get; set; } = new();
    public CodeDto? Schooling { get; set; }
    public string? SchoolLevel { get; set; }
    public string? HomeSector { get; set; }
    public int? TravelMinutes { get; set; }
    public DateOnly? AdmissionDate { get; set; }
    public ReferentDto? Referent { get; set; }

    public List<CodeDto> KnownTriggers { get; set; } = new();
    public List<CodeDto> KnownSigns { get; set; } = new();
    public List<CodeDto> KnownHelps { get; set; } = new();
    public List<CodeDto> KnownAvoid { get; set; } = new();
    public List<string> Needs { get; set; } = new();
    public List<string> Fragilities { get; set; } = new();
    public List<string> ProtectiveFactors { get; set; } = new();
    /// <summary>Distinct Excel `parole_du_jeune_debrief` quotes, most frequent first.</summary>
    public List<string> InTheirWords { get; set; } = new();
    public SelfHarmVigilanceDto? SelfHarmVigilance { get; set; }
    public ChildDocumentsDto? Documents { get; set; }
    public FileFreshnessDto FileFreshness { get; set; } = new();

    // [restricted] never sent to the transport audience
    public List<string>? Diagnoses { get; set; }
    public List<string>? DiagnosticHypotheses { get; set; }
    public string? FamilyContext { get; set; }
    public string? Siblings { get; set; }
    public string? AseStatus { get; set; }
    public List<string>? DocumentedHistory { get; set; }
    public bool? Medication { get; set; }
    public string? ExternalCare { get; set; }
    public string? FunctionalNotes { get; set; }
}

public class ReferentDto
{
    public string FirstName { get; set; } = string.Empty;
    public string RoleLabel { get; set; } = string.Empty;
}

public class SelfHarmVigilanceDto
{
    public int Count { get; set; }
    public DateOnly? LastOn { get; set; }
    public string Note { get; set; } = string.Empty;
}

public class ChildDocumentsDto
{
    /// <summary>Contrat de séjour start = Excel date_admission.</summary>
    public DateOnly? StayContractStart { get; set; }
    public DateOnly? StayContractEnd { get; set; }
    /// <summary>Generated status of the image-rights form, e.g. "Signé".</summary>
    public string? ImageRights { get; set; }
    public DateOnly? CrisisPlanUpdatedOn { get; set; }
}

public class FileFreshnessDto
{
    public DateOnly? FileUpdatedOn { get; set; }
    public DateOnly? CrisisPlanUpdatedOn { get; set; }
    public bool Stale { get; set; }
}

/// <summary>"Les 5 choses à savoir" (§4.5).</summary>
public class BriefDto
{
    public DateTime GeneratedAt { get; set; }
    public int ReadSeconds { get; set; }
    public BriefBasedOnDto BasedOn { get; set; } = new();
    public List<BriefItemDto> Items { get; set; } = new();
    public string? SayThis { get; set; }
    public string? InTheirWords { get; set; }
    public string? Vigilance { get; set; }
    public List<ContactDto> WhoToCall { get; set; } = new();
}

public class BriefBasedOnDto
{
    public int Episodes { get; set; }
    public int Feedbacks { get; set; }
    public DateOnly? FileUpdatedOn { get; set; }
}

public class BriefItemDto
{
    /// <summary>triggers | signs | helps | avoid | now</summary>
    public string Key { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Text { get; set; } = string.Empty;
    /// <summary>"Pourquoi ?" text: counts and dates.</summary>
    public string Evidence { get; set; } = string.Empty;
    public string Icon { get; set; } = string.Empty;
    /// <summary>calm | watch | tension | danger | neutral | accent</summary>
    public string Tone { get; set; } = "neutral";
    public bool? IsNew { get; set; }
}

/// <summary>"Sa journée" (§4.2).</summary>
public class DayDto
{
    public DateOnly Date { get; set; }
    public string WeekdayLabel { get; set; } = string.Empty;
    public DayCalendarDto Calendar { get; set; } = new();
    public List<DaySlotDto> Slots { get; set; } = new();
    public List<LifeEventDto> Events { get; set; } = new();
    public TipDto Tip { get; set; } = new();
}

public class DayCalendarDto
{
    /// <summary>OUVERT | FERME | WEEKEND</summary>
    public string Status { get; set; } = "OUVERT";
    public string? Reason { get; set; }
    public bool PostHoliday { get; set; }
}

public class DaySlotDto
{
    public string Slot { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    /// <summary>"HH:mm"</summary>
    public string Start { get; set; } = string.Empty;
    /// <summary>"HH:mm"</summary>
    public string End { get; set; } = string.Empty;
    /// <summary>ditep | home | transport</summary>
    public string Where { get; set; } = "home";
    public string? Activity { get; set; }
    /// <summary>calm | watch | tension</summary>
    public string Level { get; set; } = "calm";
    public double Score { get; set; }
    public List<string> Reasons { get; set; } = new();
    public List<EpisodeDto> Episodes { get; set; } = new();
    public DaySlotFeedbackDto? Feedback { get; set; }
}

public class DaySlotFeedbackDto
{
    public bool Tired { get; set; }
    public bool LowMoment { get; set; }
}

/// <summary>Excel `evenements` row (not detailed in §3.4).</summary>
public class LifeEventDto
{
    public string Id { get; set; } = string.Empty;
    public DateOnly Date { get; set; }
    /// <summary>INDIVIDUEL | UNITE | ETABLISSEMENT</summary>
    public string Scope { get; set; } = string.Empty;
    public CodeDto Type { get; set; } = new();
    /// <summary>Excel `issue`: DEFAVORABLE | ANNULEE | NEUTRE | FAVORABLE | REPORTEE</summary>
    public string? Outcome { get; set; }
    public string? Description { get; set; }
    /// <summary>calm | watch | tension | neutral</summary>
    public string Tone { get; set; } = "neutral";
}

public class InsightsDto
{
    public InsightsKpisDto Kpis { get; set; } = new();
    public List<HeatmapCellDto> Heatmap { get; set; } = new();
    public List<CodeCountDto> ByPlace { get; set; } = new();
    public List<CodeCountDto> ByTrigger { get; set; } = new();
    public List<CodeCountDto> BySign { get; set; } = new();
    public List<CodeCountDto> ByType { get; set; } = new();
    public List<StrategyStatDto> Strategies { get; set; } = new();
    public List<MonthlyCountDto> Monthly { get; set; } = new();
    public List<string> Discoveries { get; set; } = new();
    public List<ContextCountDto> Contexts { get; set; } = new();
}

public class InsightsKpisDto
{
    public int Episodes { get; set; }
    public int CalmedBefore { get; set; }
    /// <summary>0..1</summary>
    public double CalmedRate { get; set; }
    public double? MedianMinutesCalmed { get; set; }
    public double? MedianMinutesBrokeOut { get; set; }
    /// <summary>0..1</summary>
    public double FamilyInformedRate { get; set; }
}

public class HeatmapCellDto
{
    /// <summary>1 = lundi … 5 = vendredi</summary>
    public int Weekday { get; set; }
    public string Slot { get; set; } = string.Empty;
    public int Count { get; set; }
    public int BrokeOut { get; set; }
}

public class StrategyStatDto
{
    public string Code { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string? Icon { get; set; }
    public int Tried { get; set; }
    public int Helped { get; set; }
    /// <summary>0..1</summary>
    public double Rate { get; set; }
    /// <summary>helps | avoid | null (not in the file)</summary>
    public string? InFile { get; set; }
    /// <summary>0..1, Excel-wide</summary>
    public double? GlobalRate { get; set; }
    public int GlobalTried { get; set; }
}

public class MonthlyCountDto
{
    /// <summary>"yyyy-MM"</summary>
    public string Month { get; set; } = string.Empty;
    public int Count { get; set; }
    public int BrokeOut { get; set; }
}

public class ContextCountDto
{
    public string Label { get; set; } = string.Empty;
    public int Count { get; set; }
    public int Of { get; set; }
}

/// <summary>Query of GET /children/{id}/episodes.</summary>
public class EpisodeQuery
{
    public DateOnly? From { get; set; }
    public DateOnly? To { get; set; }
    public string? PlaceId { get; set; }
    public string? Slot { get; set; }
    /// <summary>EXCEL | APP | FAMILLE</summary>
    public string? Source { get; set; }
    public int? Take { get; set; }
}

public class EpisodeDto
{
    public int Id { get; set; }
    /// <summary>Excel id_incident (INC0414) or app code.</summary>
    public string Code { get; set; } = string.Empty;
    public DateOnly Date { get; set; }
    /// <summary>"HH:mm"</summary>
    public string Time { get; set; } = string.Empty;
    public string WeekdayLabel { get; set; } = string.Empty;
    public string? Slot { get; set; }
    public CodeDto? Place { get; set; }
    /// <summary>EXCEL | APP | FAMILLE</summary>
    public string Source { get; set; } = "EXCEL";
    public CodeDto? Trigger { get; set; }
    public List<CodeDto> Signs { get; set; } = new();
    public List<TriedCodeDto> Tried { get; set; } = new();
    public ToneCodeDto Outcome { get; set; } = new();
    public CodeDto Type { get; set; } = new();
    public int? Minutes { get; set; }
    public int Gravity { get; set; }
    /// <summary>One plain sentence generated from the fields.</summary>
    public string Summary { get; set; } = string.Empty;
    /// <summary>Excel recit_libre; never sent to the transport audience.</summary>
    public string? Narrative { get; set; }
    public string? ChildWords { get; set; }
    public ResponderDto? Responder { get; set; }
    public bool FamilyInformed { get; set; }
    public double? Lat { get; set; }
    public double? Lng { get; set; }
    /// <summary>Expert view: every remaining Excel column, keyed by its French column name.</summary>
    public Dictionary<string, string?>? Pro { get; set; }
    /// <summary>Set once the referent has read (and maybe corrected) an episode noted in the app (P1-4).</summary>
    public EpisodeReviewDto? Reviewed { get; set; }
}

/// <summary>Referent review of an APP / FAMILLE episode (P1-4).</summary>
public class EpisodeReviewDto
{
    /// <summary>Reviewer's first name ("Valérie").</summary>
    public string By { get; set; } = string.Empty;
    public DateTime At { get; set; }
    public bool Corrected { get; set; }
}

/// <summary>POST /episodes/{id}/review body: no draft = validated as is (P1-4).</summary>
public class EpisodeReviewRequestDto
{
    public EpisodeDraftDto? Draft { get; set; }
}

/// <summary>GET /children/{id}/episodes/pending: an episode noted in the app, waiting for the referent (P1-4).</summary>
public class PendingEpisodeDto
{
    public EpisodeDto Episode { get; set; } = new();
    /// <summary>The episode as journal chips, ready for the shared journal editor.</summary>
    public EpisodeDraftDto Draft { get; set; } = new();
    /// <summary>Who noted it ("Nadia"), with their role ("Maman d’Axel").</summary>
    public string RecordedBy { get; set; } = string.Empty;
    public string? RecordedByRole { get; set; }
    /// <summary>veille | ca-monte | famille</summary>
    public string Via { get; set; } = "famille";
    public DateTime RecordedAt { get; set; }
}

public class ResponderDto
{
    public string FirstName { get; set; } = string.Empty;
    public string RoleLabel { get; set; } = string.Empty;
    public bool KnowsChild { get; set; }
}

public class CalendarDto
{
    /// <summary>"yyyy-MM"</summary>
    public string Month { get; set; } = string.Empty;
    public List<CalendarDayDto> Days { get; set; } = new();
}

public class CalendarDayDto
{
    public DateOnly Date { get; set; }
    /// <summary>OUVERT | FERME | WEEKEND</summary>
    public string Status { get; set; } = "OUVERT";
    public string? Reason { get; set; }
    public bool PostHoliday { get; set; }
    public int Episodes { get; set; }
    /// <summary>calm | watch | tension | danger</summary>
    public string? WorstTone { get; set; }
    public List<CalendarEventDto> Events { get; set; } = new();
    /// <summary>1..5</summary>
    public int? FeedbackMood { get; set; }
}

public class CalendarEventDto
{
    public CodeDto Type { get; set; } = new();
}

// ---------------------------------------------------------------------------
// Acting
// ---------------------------------------------------------------------------

/// <summary>"Ça monte" guidance (§4.6). Also returned by /guidance/generic.</summary>
public class GuidanceDto
{
    /// <summary>1 premiers signes | 2 ça monte | 3 danger</summary>
    public int Level { get; set; }
    public string Headline { get; set; } = string.Empty;
    public string Reassurance { get; set; } = string.Empty;
    public List<ActionDto> Steps { get; set; } = new();
    public List<ActionDto> Avoid { get; set; } = new();
    public List<ActionDto> PlanB { get; set; } = new();
    public List<EmergencyNumberDto> Emergency { get; set; } = new();
    public string? SelfHarmNote { get; set; }
    public List<ContactDto> WhoToCall { get; set; } = new();
    public List<CodeDto> SignChoices { get; set; } = new();
}

public class ActionDto
{
    public string Code { get; set; } = string.Empty;
    /// <summary>Code label in the caller's vocabulary (extra, for list view).</summary>
    public string? Label { get; set; }
    public string Action { get; set; } = string.Empty;
    public string? Say { get; set; }
    public string Icon { get; set; } = string.Empty;
    public string Why { get; set; } = string.Empty;
    public ActionEvidenceDto Evidence { get; set; } = new();
    /// <summary>child | file | general</summary>
    public string Source { get; set; } = "general";
}

public class ActionEvidenceDto
{
    public int ChildHelped { get; set; }
    public int ChildTried { get; set; }
    /// <summary>0..1, null when n &lt; 5</summary>
    public double? GlobalRate { get; set; }
}

public class EmergencyNumberDto
{
    public string Number { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
}

/// <summary>POST /children/{id}/observations body.</summary>
public class ObservationCreateRequest
{
    public int Level { get; set; }
    public List<string> Signs { get; set; } = new();
    public string? PlaceId { get; set; }
    public string ActionCode { get; set; } = string.Empty;
    public bool Helped { get; set; }
}

// ---------------------------------------------------------------------------
// Collecting
// ---------------------------------------------------------------------------

public class FeedbackDto
{
    public int Id { get; set; }
    public string ChildId { get; set; } = string.Empty;
    public DateOnly Date { get; set; }
    /// <summary>1 très bien … 5 très difficile</summary>
    public int Mood { get; set; }
    public List<string> TiredSlots { get; set; } = new();
    /// <summary>none | small | big</summary>
    public string LowMoment { get; set; } = "none";
    public string? LowSlot { get; set; }
    /// <summary>good | medium | bad</summary>
    public string Sleep { get; set; } = "good";
    public List<string> Tags { get; set; } = new();
    public List<string> Helped { get; set; } = new();
    public string? Note { get; set; }
    public bool ViaVoice { get; set; }
    public string? AuthorName { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class FeedbackCreateDto
{
    public DateOnly Date { get; set; }
    public int Mood { get; set; }
    public List<string> TiredSlots { get; set; } = new();
    public string LowMoment { get; set; } = "none";
    public string? LowSlot { get; set; }
    public string Sleep { get; set; } = "good";
    /// <summary>DEC_* codes</summary>
    public List<string> Tags { get; set; } = new();
    /// <summary>STR_* codes</summary>
    public List<string> Helped { get; set; } = new();
    public string? Note { get; set; }
    public bool ViaVoice { get; set; }
}

public class FeedbackResultDto
{
    public FeedbackDto Feedback { get; set; } = new();
    public string Thanks { get; set; } = string.Empty;
    public TipDto TomorrowTip { get; set; } = new();
    public MemoryNoteDto? MemoryProposal { get; set; }
}

public class CrisisSessionCreateDto
{
    /// <summary>detector | manual</summary>
    public string Source { get; set; } = "manual";
    /// <summary>benign | severe</summary>
    public string Simulate { get; set; } = "benign";
    public double? Lat { get; set; }
    public double? Lng { get; set; }
    public int? ZoneId { get; set; }
}

public class CrisisSessionDto
{
    public int Id { get; set; }
    public DateTime StartedAt { get; set; }
    /// <summary>benign | severe</summary>
    public string Severity { get; set; } = "benign";
    public string SeverityReason { get; set; } = string.Empty;
    public bool Recording { get; set; } = true;
    public List<ContactDto> Notified { get; set; } = new();
    public int AckDeadlineSeconds { get; set; }
}

public class CrisisAckDto
{
    public DateTime AcknowledgedAt { get; set; }
}

public class CrisisEscalationDto
{
    public ContactDto Calling { get; set; } = new();
    public string Reason { get; set; } = string.Empty;
}

public class CrisisAnalysisDto
{
    public int DurationSeconds { get; set; }
    public List<TranscriptLineDto> Transcript { get; set; } = new();
    public string Summary { get; set; } = string.Empty;
    public EpisodeDraftDto Draft { get; set; } = new();
    public string ConfidenceNote { get; set; } = string.Empty;
}

public class TranscriptLineDto
{
    /// <summary>Seconds since the start of the recording.</summary>
    public int At { get; set; }
    /// <summary>adulte | enfant</summary>
    public string Speaker { get; set; } = "adulte";
    public string Text { get; set; } = string.Empty;
}

/// <summary>Journal draft prefilled by the (mock) AI, edited and validated by the human.</summary>
public class EpisodeDraftDto
{
    public string? TriggerCode { get; set; }
    public List<string> SignCodes { get; set; } = new();
    public List<string> StrategyCodes { get; set; } = new();
    public List<string> HelpedCodes { get; set; } = new();
    /// <summary>DESESCALADE_REUSSIE | CRISE_SANS_ATTEINTE | PASSAGE_A_LACTE</summary>
    public string Outcome { get; set; } = "DESESCALADE_REUSSIE";
    /// <summary>TYPE_VIOLENCE code</summary>
    public string TypeCode { get; set; } = string.Empty;
    public int Minutes { get; set; }
    public string PlaceLabel { get; set; } = string.Empty;
    public double? Lat { get; set; }
    public double? Lng { get; set; }
}

public class MemoryNoteDto
{
    public int Id { get; set; }
    public string Text { get; set; } = string.Empty;
    /// <summary>file | ai | parent | team</summary>
    public string Kind { get; set; } = "parent";
    public string Source { get; set; } = string.Empty;
    public DateTime CreatedOn { get; set; }
    public bool Pinned { get; set; }
}

public class MemoryNoteCreateDto
{
    public string Text { get; set; } = string.Empty;
    /// <summary>Defaults from the audience: parent → parent, referent → team; ai when accepting a proposal.</summary>
    public string? Kind { get; set; }
    public bool Pinned { get; set; }
}

public class MemoryNoteUpdateDto
{
    public string? Text { get; set; }
    public bool? Pinned { get; set; }
}

// ---------------------------------------------------------------------------
// Map
// ---------------------------------------------------------------------------

public class MapDto
{
    public SiteMapDto Site { get; set; } = new();
    public GeoMapDto Geo { get; set; } = new();
}

public class SiteMapDto
{
    /// <summary>"0 0 360 520"</summary>
    public string ViewBox { get; set; } = "0 0 360 520";
    public List<SitePlaceDto> Places { get; set; } = new();
}

public class SitePlaceDto
{
    public string Id { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string? Icon { get; set; }
    public double X { get; set; }
    public double Y { get; set; }
    public double W { get; set; }
    public double H { get; set; }
    /// <summary>Excel type_espace: COLLECTIF | TRANSIT | INDIVIDUEL | EXTERIEUR (outdoor → dashed outline).</summary>
    public string Kind { get; set; } = string.Empty;
    public int Total { get; set; }
    public int Calmed { get; set; }
    public int BrokeOut { get; set; }
    /// <summary>neutral | watch | tension</summary>
    public string Level { get; set; } = "neutral";
    /// <summary>Keyed "S1" … "S9".</summary>
    public Dictionary<string, int> BySlot { get; set; } = new();
    public CodeDto? TopTrigger { get; set; }
    /// <summary>The action that worked best there.</summary>
    public string? Tip { get; set; }
    /// <summary>Excel caracteristiques (expert room sheet).</summary>
    public string? Characteristics { get; set; }
}

public class GeoMapDto
{
    /// <summary>[lng, lat]</summary>
    public double[] Center { get; set; } = Array.Empty<double>();
    /// <summary>[[minLng, minLat], [maxLng, maxLat]]</summary>
    public double[][] Bounds { get; set; } = Array.Empty<double[]>();
    public List<ZoneDto> Zones { get; set; } = new();
    public List<GeoPointDto> Points { get; set; } = new();
    public DitepMarkerDto Ditep { get; set; } = new();
    /// <summary>The child's home (fictional position), when the generated geo data has one.</summary>
    public HomeMarkerDto? Home { get; set; }
}

public class ZoneDto
{
    public int Id { get; set; }
    public string Label { get; set; } = string.Empty;
    /// <summary>calm | stress</summary>
    public string Kind { get; set; } = "calm";
    public double Lat { get; set; }
    public double Lng { get; set; }
    public double RadiusM { get; set; }
    public string? Note { get; set; }
    /// <summary>seed | user | auto</summary>
    public string Source { get; set; } = "seed";
    public int Episodes { get; set; }
}

public class ZoneCreateDto
{
    public string Label { get; set; } = string.Empty;
    /// <summary>calm | stress</summary>
    public string Kind { get; set; } = "calm";
    public double Lat { get; set; }
    public double Lng { get; set; }
    public double RadiusM { get; set; } = 80;
    public string? Note { get; set; }
    /// <summary>user (default) | auto (accepted from a ZoneProposalDto, spec §4.3)</summary>
    public string? Source { get; set; }
}

/// <summary>
/// "2 épisodes ici. En faire un lieu difficile ?" (spec §4.3, P1-3): located episodes cluster around a point no zone
/// covers yet. GET /children/{id}/zones/proposal answers 204 when there is nothing to propose.
/// </summary>
public class ZoneProposalDto
{
    public double Lat { get; set; }
    public double Lng { get; set; }
    public double RadiusM { get; set; }
    /// <summary>Located episodes (all sources) within ~150 m, the new one included.</summary>
    public int Episodes { get; set; }
    /// <summary>Suggested name, e.g. "Maison, le soir".</summary>
    public string Label { get; set; } = string.Empty;
    public string? Note { get; set; }
    /// <summary>The most recent episode at that point (key for "Plus tard").</summary>
    public int? EpisodeId { get; set; }
}

public class GeoPointDto
{
    public int EpisodeId { get; set; }
    public double Lat { get; set; }
    public double Lng { get; set; }
    /// <summary>calm | watch | tension | danger</summary>
    public string Tone { get; set; } = "watch";
    public string Label { get; set; } = string.Empty;
    public DateOnly Date { get; set; }
}

public class HomeMarkerDto
{
    public double Lat { get; set; }
    public double Lng { get; set; }
    public string Label { get; set; } = string.Empty;
}

public class DitepMarkerDto
{
    public double Lat { get; set; }
    public double Lng { get; set; }
    public string Label { get; set; } = string.Empty;
    public int Episodes { get; set; }
}

// ---------------------------------------------------------------------------
// Forum
// ---------------------------------------------------------------------------

/// <summary>Query of GET /forum/posts.</summary>
public class ForumQuery
{
    public string? Topic { get; set; }
    /// <summary>top | recent | foryou</summary>
    public string? Sort { get; set; }
    public string? ChildId { get; set; }
    public string? Q { get; set; }
}

public class AuthorDto
{
    public string Name { get; set; } = string.Empty;
    /// <summary>parent | pro | ancien | equipe-relais</summary>
    public string Badge { get; set; } = "parent";
    public string? RoleLabel { get; set; }
    public string AvatarSeed { get; set; } = string.Empty;
}

public class PostSummaryDto
{
    public int Id { get; set; }
    public string Topic { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Excerpt { get; set; } = string.Empty;
    public AuthorDto Author { get; set; } = new();
    public int Likes { get; set; }
    public bool LikedByMe { get; set; }
    /// <summary>Number of replies.</summary>
    public int Replies { get; set; }
    public string? BestReplyExcerpt { get; set; }
    public bool ValidatedByPro { get; set; }
    public string? ForYouReason { get; set; }
    public DateTime CreatedOn { get; set; }
    public bool FromDataset { get; set; }
}

/// <summary>
/// Post page. Same fields as <see cref="PostSummaryDto"/> except that <c>replies</c> is the list
/// (the count moves to <c>replyCount</c>), plus body and situation.
/// </summary>
public class PostDto
{
    public int Id { get; set; }
    public string Topic { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Excerpt { get; set; } = string.Empty;
    public AuthorDto Author { get; set; } = new();
    public int Likes { get; set; }
    public bool LikedByMe { get; set; }
    public int ReplyCount { get; set; }
    public string? BestReplyExcerpt { get; set; }
    public bool ValidatedByPro { get; set; }
    public string? ForYouReason { get; set; }
    public DateTime CreatedOn { get; set; }
    public bool FromDataset { get; set; }
    public string Body { get; set; } = string.Empty;
    public PostSituationDto? Situation { get; set; }
    /// <summary>Sorted by likes, most liked first.</summary>
    public List<ReplyDto> Replies { get; set; } = new();
}

public class PostSituationDto
{
    public CodeDto Trigger { get; set; } = new();
    /// <summary>6-10 | 11-14 | 15-18</summary>
    public string? AgeBand { get; set; }
    public CodeDto? Place { get; set; }
}

public class ReplyDto
{
    public int Id { get; set; }
    public AuthorDto Author { get; set; } = new();
    public string Text { get; set; } = string.Empty;
    public CodeDto? Strategy { get; set; }
    public ReplyEvidenceDto? Evidence { get; set; }
    public int Likes { get; set; }
    public bool LikedByMe { get; set; }
    public bool ValidatedByPro { get; set; }
    public DateTime CreatedOn { get; set; }
}

public class ReplyEvidenceDto
{
    public int Helped { get; set; }
    public int Tried { get; set; }
}

public class PostCreateDto
{
    public string Topic { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
}

public class ReplyCreateDto
{
    public string Text { get; set; } = string.Empty;
    public string? StrategyCode { get; set; }
}

public class LikeResultDto
{
    public int Likes { get; set; }
    public bool LikedByMe { get; set; }
}

// ---------------------------------------------------------------------------
// Team (P2-1): establishment insights for the referent, GET /team/insights
// ---------------------------------------------------------------------------

/// <summary>What the whole Excel incident journal teaches (referent only). Every number is computed live.</summary>
public class TeamInsightsDto
{
    public TeamScopeDto Scope { get; set; } = new();
    /// <summary>Crisis broke out (PASSAGE_A_LACTE): risk = first adult did not know the child, baseline = knew them.</summary>
    public TeamComparisonDto KnowsChild { get; set; } = new();
    /// <summary>Identified triggers (NON_IDENTIFIE excluded) that are not in the child's file.</summary>
    public RatioDto NewTriggers { get; set; } = new();
    public RatioDto FamilyInformed { get; set; } = new();
    /// <summary>Episodes with at least one early sign observed.</summary>
    public RatioDto EarlySigns { get; set; } = new();
    public double? MedianMinutesCalmed { get; set; }
    public double? MedianMinutesBrokeOut { get; set; }
    /// <summary>Crisis broke out: risk = fewer staff present than planned, baseline = full team.</summary>
    public TeamComparisonDto Staffing { get; set; } = new();
    /// <summary>Strategies that calm best (polarity "do", tried ≥ 10), best first.</summary>
    public List<StrategyStatDto> BestStrategies { get; set; } = new();
    /// <summary>Counter-productive strategies (polarity "avoid", tried ≥ 10), worst first.</summary>
    public List<StrategyStatDto> AvoidStrategies { get; set; } = new();
    /// <summary>Establishment week: weekday 1..5 × slot, non-empty cells.</summary>
    public List<HeatmapCellDto> Heatmap { get; set; } = new();
    /// <summary>Places at the DITEP, most episodes first.</summary>
    public List<TeamPlaceDto> ByPlace { get; set; } = new();
    /// <summary>Most frequent identified triggers; `inFile` unset.</summary>
    public List<CodeCountDto> TopTriggers { get; set; } = new();
    /// <summary>The referent's children (all sources), most worrying first.</summary>
    public List<TeamChildDto> Children { get; set; } = new();
}

public class TeamScopeDto
{
    public int Episodes { get; set; }
    public int Children { get; set; }
    public int ChildrenWithEpisodes { get; set; }
    public int Staff { get; set; }
    public DateOnly? From { get; set; }
    public DateOnly? To { get; set; }
}

public class RatioDto
{
    public int Count { get; set; }
    public int Of { get; set; }
    /// <summary>0..1</summary>
    public double Rate { get; set; }
}

public class TeamComparisonDto
{
    public RatioDto Risk { get; set; } = new();
    public RatioDto Baseline { get; set; } = new();
}

public class TeamPlaceDto : CodeCountDto
{
    public int BrokeOut { get; set; }
}

public class TeamChildDto : ChildSummaryDto
{
    /// <summary>Episodes this year, every source.</summary>
    public int Episodes { get; set; }
    /// <summary>Triggers seen at least twice and not in the child's file ("nouveau").</summary>
    public List<CodeCountDto> NewTriggers { get; set; } = new();
    /// <summary>"Ce que le dossier ne dit pas encore" sentences (at most 2).</summary>
    public List<string> Discoveries { get; set; } = new();
}

// ---------------------------------------------------------------------------
// « Je veux de l’aide » (demandes d’aide aux proches qui voient l’enfant)
// ---------------------------------------------------------------------------

/// <summary>Réponse à la création. Ne dit jamais qui est prévenu, seulement combien.</summary>
public class HelpRequestCreatedDto
{
    public int Id { get; set; }
    public string Status { get; set; } = "open";           // open | seen | closed
    public int NotifiedCount { get; set; }
    public string Greeting { get; set; } = string.Empty;
    /// <summary>Téléphone de la première personne à appeler du brief du demandeur (peut être absent).</summary>
    public string? DirectCallPhone { get; set; }
}

/// <summary>État de la demande, vu par le demandeur.</summary>
public class HelpRequestDto
{
    public int Id { get; set; }
    public string Status { get; set; } = "open";
    public DateTime CreatedAt { get; set; }
    public DateTime? SeenAt { get; set; }
}

/// <summary>Demande reçue par un proche (bandeau « Nadia demande de l’aide »).</summary>
public class IncomingHelpDto
{
    public int Id { get; set; }
    public string ChildId { get; set; } = string.Empty;
    public string ChildFirstName { get; set; } = string.Empty;
    public string RequesterName { get; set; } = string.Empty;
    public string RequesterRole { get; set; } = string.Empty;
    public string? RequesterPhone { get; set; }
    public string Status { get; set; } = "open";
    public DateTime CreatedAt { get; set; }
}

/// <summary>Un tour de la conversation avec l’assistant (envoyé par la page, jamais stocké).</summary>
public class HelpMessageDto
{
    /// <summary>user | assistant</summary>
    public string Role { get; set; } = string.Empty;
    public string Text { get; set; } = string.Empty;
}

/// <summary>Corps de <c>POST /help-requests/{id}/messages</c>: toute la conversation, le dernier tour vient de l’adulte.</summary>
public class HelpMessagesRequest
{
    public const int MaxTurns = 30;
    public const int MaxTurnLength = 1000;
    public const string InvalidDetail = "Jusqu’à 30 messages de 1000 caractères au plus ; le dernier vient de vous.";

    public List<HelpMessageDto>? Messages { get; set; }

    /// <summary>Tours validés (1 à 30, ≤ 1000 caractères, rôles connus, dernier = user non vide), sinon null.</summary>
    public List<CareBridgeApi.Services.ChatTurn>? ToTurns()
    {
        var messages = Messages ?? new List<HelpMessageDto>();
        var valid = messages.Count is > 0 and <= MaxTurns
                    && messages.All(m => m is not null && m.Role is "user" or "assistant" && m.Text is { Length: <= MaxTurnLength })
                    && messages[^1].Role == "user" && !string.IsNullOrWhiteSpace(messages[^1].Text);
        return valid ? messages.Select(m => new CareBridgeApi.Services.ChatTurn(m.Role, m.Text)).ToList() : null;
    }
}

/// <summary>Réponse de l’assistant.</summary>
public class AssistantReplyDto
{
    public string Reply { get; set; } = string.Empty;
    /// <summary>ai | scripted | safety</summary>
    public string Mode { get; set; } = "scripted";
}
