using System.ComponentModel.DataAnnotations;

namespace CareBridgeApi.Models;

// ============================================================================
// App tables (not in the Excel). Seeded rows carry Source = "seed" (or the
// generated file name); rows created during the demo carry Source = "user" / "APP".
// Timestamps are naive local time (Europe/Paris), from IClock.
// ============================================================================

/// <summary>Demo persona (§1.4, §5.6 G1). Audience: parent | transport | referent.</summary>
public class Persona
{
    [Key, StringLength(40)] public string PersonaId { get; set; } = string.Empty;   // "nadia", "karim", "valerie"
    [StringLength(100)] public string FirstName { get; set; } = string.Empty;
    [StringLength(150)] public string RoleLabel { get; set; } = string.Empty;       // "Maman d'Axel"
    [StringLength(250)] public string? Tagline { get; set; }
    [StringLength(20)] public string Audience { get; set; } = "parent";              // parent | transport | referent
    [StringLength(10)] public string TrainingLevel { get; set; } = "novice";        // novice | expert (default setting)
    [StringLength(60)] public string AvatarSeed { get; set; } = string.Empty;
    [StringLength(20)] public string? StaffId { get; set; }                          // Excel equipe id (Valérie = P10)
    /// <summary>';'-joined child ids this persona may see. Empty for a referent = every child with ReferentId = StaffId.</summary>
    [StringLength(500)] public string? ChildIds { get; set; }
    [StringLength(20)] public string? DefaultChildId { get; set; }
    public int SortOrder { get; set; }
    /// <summary>Fictional phone number (demo).</summary>
    [StringLength(30)] public string? Phone { get; set; }
}

/// <summary>"Je veux de l'aide": a persona asks for help about a child; relatives see it and mark it seen/closed.</summary>
public class HelpRequest
{
    [Key] public int Id { get; set; }
    [StringLength(20)] public string ChildId { get; set; } = string.Empty;
    [StringLength(40)] public string PersonaId { get; set; } = string.Empty;
    [StringLength(10)] public string Status { get; set; } = "open";                  // open | seen | closed
    [StringLength(40)] public string? SeenByPersonaId { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? SeenAt { get; set; }
    public DateTime? ClosedAt { get; set; }
}

/// <summary>Web Push subscription of a persona's device.</summary>
public class PushEndpoint
{
    [Key] public int Id { get; set; }
    [StringLength(40)] public string PersonaId { get; set; } = string.Empty;
    [StringLength(600)] public string Endpoint { get; set; } = string.Empty;
    [StringLength(200)] public string P256dh { get; set; } = string.Empty;
    [StringLength(100)] public string Auth { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}

/// <summary>Per-persona settings (PUT /me/settings). One row per persona, created on first change.</summary>
public class PersonaSettings
{
    [Key, StringLength(40)] public string PersonaId { get; set; } = string.Empty;
    [StringLength(10)] public string TrainingLevel { get; set; } = "novice";        // novice | expert
    public bool LargeText { get; set; }
    public bool ReducedMotion { get; set; }
    public bool LegibleFont { get; set; }
    public bool ConsentAudio { get; set; }
    public bool ConsentLocation { get; set; }
    public bool ConsentShareCircle { get; set; }
    public bool ConsentImageRights { get; set; }
    public DateTime UpdatedAt { get; set; }
}

/// <summary>A child's circle: who is notified / called during a crisis (§5.6 G2).</summary>
public class CircleContact
{
    [Key] public int Id { get; set; }
    [StringLength(20)] public string ChildId { get; set; } = string.Empty;
    [StringLength(100)] public string Name { get; set; } = string.Empty;
    [StringLength(150)] public string Relation { get; set; } = string.Empty;        // "Référente", "Grand-mère"
    [StringLength(30)] public string Phone { get; set; } = string.Empty;
    public bool NotifyOnCrisis { get; set; }
    public bool CallIfNoFeedback { get; set; }
    public int Order { get; set; }
    [StringLength(20)] public string? StaffId { get; set; }
    [StringLength(40)] public string? PersonaId { get; set; }
    [StringLength(20)] public string Source { get; set; } = "seed";
}

/// <summary>Parent's evening feedback (§4.4 "Retour du soir").</summary>
public class EveningFeedback
{
    [Key] public int Id { get; set; }
    [StringLength(20)] public string ChildId { get; set; } = string.Empty;
    [StringLength(40)] public string? PersonaId { get; set; }
    public DateOnly Date { get; set; }
    public int Mood { get; set; }                                                    // 1 (très bien) … 5 (très difficile)
    [StringLength(60)] public string? TiredSlots { get; set; }                       // ';'-joined S1…S9
    [StringLength(10)] public string LowMoment { get; set; } = "none";               // none | small | big
    [StringLength(4)] public string? LowSlot { get; set; }
    [StringLength(10)] public string Sleep { get; set; } = "good";                   // good | medium | bad
    [StringLength(500)] public string? Tags { get; set; }                            // ';'-joined DEC_* codes
    [StringLength(500)] public string? Helped { get; set; }                          // ';'-joined STR_* codes
    public string? Note { get; set; }
    public bool ViaVoice { get; set; }
    public DateTime CreatedAt { get; set; }
    [StringLength(20)] public string Source { get; set; } = "APP";                   // GENERATED (G7) | APP
}

/// <summary>Mocked on-device crisis detection session (§4.4 Veille).</summary>
public class CrisisSession
{
    [Key] public int Id { get; set; }
    [StringLength(20)] public string ChildId { get; set; } = string.Empty;
    [StringLength(40)] public string? PersonaId { get; set; }
    [StringLength(20)] public string Source { get; set; } = "manual";                // detector | manual
    [StringLength(20)] public string Simulate { get; set; } = "benign";              // benign | severe
    [StringLength(20)] public string Severity { get; set; } = "benign";              // benign | severe
    [StringLength(250)] public string? SeverityReason { get; set; }
    [StringLength(20)] public string Status { get; set; } = "recording";             // recording | acknowledged | calling | ended | saved
    public DateTime StartedAt { get; set; }
    public DateTime? AcknowledgedAt { get; set; }
    public DateTime? EscalatedAt { get; set; }
    public DateTime? EndedAt { get; set; }
    public double? Lat { get; set; }
    public double? Lng { get; set; }
    public int? ZoneId { get; set; }
    public int? IncidentId { get; set; }
}

/// <summary>Green (calm) / red (stress) zone on the "Nos lieux" map (§4.3).</summary>
public class Zone
{
    [Key] public int Id { get; set; }
    [StringLength(20)] public string? ChildId { get; set; }
    [StringLength(40)] public string? PersonaId { get; set; }
    [StringLength(150)] public string Label { get; set; } = string.Empty;
    [StringLength(10)] public string Kind { get; set; } = "calm";                    // calm | stress
    public double Lat { get; set; }
    public double Lng { get; set; }
    public double RadiusM { get; set; } = 80;
    public string? Note { get; set; }
    [StringLength(10)] public string Source { get; set; } = "seed";                  // seed | user | auto
    public DateTime CreatedAt { get; set; }
}

/// <summary>"Ce que Relais retient" (§4.7 Mémoire).</summary>
public class MemoryNote
{
    [Key] public int Id { get; set; }
    [StringLength(20)] public string ChildId { get; set; } = string.Empty;
    public string Text { get; set; } = string.Empty;
    [StringLength(10)] public string Kind { get; set; } = "parent";                  // file | ai | parent | team
    [StringLength(150)] public string Source { get; set; } = string.Empty;           // "Dossier DITEP · besoins", "Nadia"
    [StringLength(40)] public string? PersonaId { get; set; }
    public bool Pinned { get; set; }
    public DateTime CreatedAt { get; set; }
}

/// <summary>Forum post (§4.8, §5.7). Likes = BaseLikes (seeded) + ForumLikes rows.</summary>
public class ForumPost
{
    [Key] public int Id { get; set; }
    [StringLength(40)] public string Topic { get; set; } = string.Empty;             // vocab-fr.json FORUM_TOPICS id
    [StringLength(250)] public string Title { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
    [StringLength(100)] public string AuthorName { get; set; } = string.Empty;
    [StringLength(20)] public string AuthorBadge { get; set; } = "parent";           // parent | pro | ancien | equipe-relais
    [StringLength(150)] public string? AuthorRoleLabel { get; set; }
    [StringLength(60)] public string? AuthorAvatarSeed { get; set; }
    [StringLength(40)] public string? PersonaId { get; set; }                        // set when posted by a demo persona
    [StringLength(20)] public string? AuthorStaffId { get; set; }
    [StringLength(60)] public string? TriggerCode { get; set; }                      // situation
    [StringLength(10)] public string? AgeBand { get; set; }                          // 6-10 | 11-14 | 15-18
    [StringLength(10)] public string? PlaceId { get; set; }
    public bool ValidatedByPro { get; set; }
    public bool FromDataset { get; set; }
    [StringLength(20)] public string? SourceIncidentCode { get; set; }
    public int BaseLikes { get; set; }
    public DateTime CreatedAt { get; set; }
    [StringLength(20)] public string Source { get; set; } = "seed";                  // EXCEL | seed | user

    public ICollection<ForumReply> Replies { get; set; } = new List<ForumReply>();
}

public class ForumReply
{
    [Key] public int Id { get; set; }
    public int PostId { get; set; }
    public ForumPost? Post { get; set; }
    public string Text { get; set; } = string.Empty;
    [StringLength(100)] public string AuthorName { get; set; } = string.Empty;
    [StringLength(20)] public string AuthorBadge { get; set; } = "parent";
    [StringLength(150)] public string? AuthorRoleLabel { get; set; }
    [StringLength(60)] public string? AuthorAvatarSeed { get; set; }
    [StringLength(40)] public string? PersonaId { get; set; }
    [StringLength(20)] public string? AuthorStaffId { get; set; }
    [StringLength(60)] public string? StrategyCode { get; set; }
    public int? EvidenceHelped { get; set; }
    public int? EvidenceTried { get; set; }
    public bool ValidatedByPro { get; set; }
    public int BaseLikes { get; set; }
    public DateTime CreatedAt { get; set; }
    [StringLength(20)] public string Source { get; set; } = "seed";
}

/// <summary>A persona's like on a post or a reply (exactly one of PostId / ReplyId).</summary>
public class ForumLike
{
    [Key] public int Id { get; set; }
    [StringLength(40)] public string PersonaId { get; set; } = string.Empty;
    public int? PostId { get; set; }
    public int? ReplyId { get; set; }
    public DateTime CreatedAt { get; set; }
}

/// <summary>Mocked access journal lines for the privacy centre (§4.11, §5.6 G11).</summary>
public class AccessLogEntry
{
    [Key] public int Id { get; set; }
    [StringLength(40)] public string? PersonaId { get; set; }
    [StringLength(20)] public string? ChildId { get; set; }
    public DateTime At { get; set; }
    [StringLength(250)] public string Text { get; set; } = string.Empty;
}
