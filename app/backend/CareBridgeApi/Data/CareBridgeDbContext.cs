using Microsoft.EntityFrameworkCore;
using CareBridgeApi.Models;

namespace CareBridgeApi.Data;

public class CareBridgeDbContext : DbContext
{
    public CareBridgeDbContext(DbContextOptions<CareBridgeDbContext> options) : base(options) { }

    public DbSet<ChildProfile> ChildProfiles => Set<ChildProfile>();
    public DbSet<BehaviourType> BehaviourTypes => Set<BehaviourType>();
    public DbSet<Incident> Incidents => Set<Incident>();
    public DbSet<IncidentBehaviour> IncidentBehaviours => Set<IncidentBehaviour>();
    public DbSet<IncidentTrigger> IncidentTriggers => Set<IncidentTrigger>();
    public DbSet<Intervention> Interventions => Set<Intervention>();
    public DbSet<InterventionOutcome> InterventionOutcomes => Set<InterventionOutcome>();
    public DbSet<IncidentIntervention> IncidentInterventions => Set<IncidentIntervention>();
    public DbSet<ChildInterventionPreference> ChildInterventionPreferences => Set<ChildInterventionPreference>();
    public DbSet<ChildSupportInstruction> ChildSupportInstructions => Set<ChildSupportInstruction>();
    public DbSet<CurrentObservation> CurrentObservations => Set<CurrentObservation>();

    protected override void OnModelCreating(ModelBuilder mb)
    {
        // ChildProfiles
        mb.Entity<ChildProfile>(e =>
        {
            e.ToTable("ChildProfiles");
            e.HasKey(p => p.ChildId);
            e.Property(p => p.ChildId).HasMaxLength(20);
            e.Property(p => p.FirstName).HasMaxLength(100).IsRequired();
            e.Property(p => p.LastName).HasMaxLength(100).IsRequired();
            e.Property(p => p.PhotoUrl).HasMaxLength(500);
            e.Property(p => p.CommunicationType).HasMaxLength(250).IsRequired();
            e.Property(p => p.KnownTriggersSummary).HasMaxLength(500);
            e.Property(p => p.EmergencyContactRef).HasMaxLength(200).IsRequired();
            e.Property(p => p.CarePlanReference).HasMaxLength(100);
            e.Property(p => p.DevelopmentalNotes).HasColumnType("nvarchar(max)");
            e.Property(p => p.KnownConditions).HasColumnType("nvarchar(max)");
            e.Property(p => p.IsActive).HasDefaultValue(true);
            e.Property(p => p.CreatedAt).HasDefaultValueSql("SYSUTCDATETIME()");
            e.Property(p => p.UpdatedAt).HasDefaultValueSql("SYSUTCDATETIME()");
        });

        // BehaviourTypes
        mb.Entity<BehaviourType>(e =>
        {
            e.ToTable("BehaviourTypes");
            e.HasKey(b => b.BehaviourTypeId);
            e.Property(b => b.BehaviourName).HasMaxLength(100).IsRequired();
            e.Property(b => b.Category).HasMaxLength(50).IsRequired();
            e.Property(b => b.Description).HasMaxLength(500);
            e.HasIndex(b => b.BehaviourName).IsUnique();
        });

        // Incidents
        mb.Entity<Incident>(e =>
        {
            e.ToTable("Incidents");
            e.HasKey(i => i.IncidentId);
            e.Property(i => i.IncidentCode).HasMaxLength(20).IsRequired();
            e.Property(i => i.ChildId).HasMaxLength(20).IsRequired();
            e.Property(i => i.Context).HasMaxLength(100).IsRequired();
            e.Property(i => i.Severity).HasMaxLength(20).IsRequired();
            e.Property(i => i.RecordedByRole).HasMaxLength(100);
            e.Property(i => i.Description).HasColumnType("nvarchar(max)");
            e.HasOne(i => i.Child)
              .WithMany(c => c.Incidents)
              .HasForeignKey(i => i.ChildId)
              .OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(i => i.IncidentCode).IsUnique();
            e.HasIndex(i => new { i.ChildId, i.IncidentDate });
        });

        // IncidentBehaviours
        mb.Entity<IncidentBehaviour>(e =>
        {
            e.ToTable("IncidentBehaviours");
            e.HasKey(ib => ib.IncidentBehaviourId);
            e.HasOne(ib => ib.Incident)
              .WithMany(i => i.IncidentBehaviours)
              .HasForeignKey(ib => ib.IncidentId)
              .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(ib => ib.BehaviourType)
              .WithMany(b => b.IncidentBehaviours)
              .HasForeignKey(ib => ib.BehaviourTypeId);
            e.HasIndex(ib => new { ib.IncidentId, ib.BehaviourTypeId }).IsUnique();
            e.Property(ib => ib.IntensityNotes).HasMaxLength(250);
        });

        // IncidentTriggers
        mb.Entity<IncidentTrigger>(e =>
        {
            e.ToTable("IncidentTriggers");
            e.HasKey(t => t.IncidentTriggerId);
            e.Property(t => t.TriggerName).HasMaxLength(150).IsRequired();
            e.Property(t => t.ConfidenceLevel).HasMaxLength(20).IsRequired();
            e.HasOne(t => t.Incident)
              .WithMany(i => i.IncidentTriggers)
              .HasForeignKey(t => t.IncidentId)
              .OnDelete(DeleteBehavior.Cascade);
        });

        // Interventions
        mb.Entity<Intervention>(e =>
        {
            e.ToTable("Interventions");
            e.HasKey(iv => iv.InterventionId);
            e.Property(iv => iv.InterventionName).HasMaxLength(150).IsRequired();
            e.Property(iv => iv.Category).HasMaxLength(100);
            e.Property(iv => iv.Description).HasMaxLength(500);
            e.HasIndex(iv => iv.InterventionName).IsUnique();
        });

        // InterventionOutcomes
        mb.Entity<InterventionOutcome>(e =>
        {
            e.ToTable("InterventionOutcomes");
            e.HasKey(o => o.OutcomeId);
            e.Property(o => o.OutcomeName).HasMaxLength(50).IsRequired();
            e.Property(o => o.EffectivenessScore).HasColumnType("decimal(3,2)");
            e.HasIndex(o => o.OutcomeName).IsUnique();
        });

        // IncidentInterventions
        mb.Entity<IncidentIntervention>(e =>
        {
            e.ToTable("IncidentInterventions");
            e.HasKey(ii => ii.IncidentInterventionId);
            e.HasOne(ii => ii.Incident)
              .WithMany(i => i.IncidentInterventions)
              .HasForeignKey(ii => ii.IncidentId)
              .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(ii => ii.Intervention)
              .WithMany(iv => iv.IncidentInterventions)
              .HasForeignKey(ii => ii.InterventionId);
            e.HasOne(ii => ii.Outcome)
              .WithMany(o => o.IncidentInterventions)
              .HasForeignKey(ii => ii.OutcomeId);
            e.Property(ii => ii.Notes).HasMaxLength(500);
        });

        // ChildInterventionPreferences
        mb.Entity<ChildInterventionPreference>(e =>
        {
            e.ToTable("ChildInterventionPreferences");
            e.HasKey(p => p.PreferenceId);
            e.Property(p => p.ChildId).HasMaxLength(20).IsRequired();
            e.HasOne(p => p.Child)
              .WithMany(c => c.InterventionPreferences)
              .HasForeignKey(p => p.ChildId)
              .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(p => p.Intervention)
              .WithMany(iv => iv.ChildPreferences)
              .HasForeignKey(p => p.InterventionId);
            e.Property(p => p.PreferredContext).HasMaxLength(100);
            e.Property(p => p.ValidatedBy).HasMaxLength(150);
            e.Property(p => p.Notes).HasMaxLength(500);
        });

        // ChildSupportInstructions
        mb.Entity<ChildSupportInstruction>(e =>
        {
            e.ToTable("ChildSupportInstructions");
            e.HasKey(s => s.InstructionId);
            e.Property(s => s.ChildId).HasMaxLength(20).IsRequired();
            e.Property(s => s.InstructionType).HasMaxLength(10).IsRequired();
            e.Property(s => s.InstructionText).HasMaxLength(500).IsRequired();
            e.Property(s => s.Priority).HasMaxLength(20).IsRequired();
            e.Property(s => s.Source).HasMaxLength(100).IsRequired();
            e.Property(s => s.ValidatedBy).HasMaxLength(150);
            e.HasOne(s => s.Child)
              .WithMany(c => c.SupportInstructions)
              .HasForeignKey(s => s.ChildId)
              .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(s => s.RelatedBehaviourType)
              .WithMany()
              .HasForeignKey(s => s.RelatedBehaviourTypeId);
        });

        // CurrentObservations
        mb.Entity<CurrentObservation>(e =>
        {
            e.ToTable("CurrentObservations");
            e.HasKey(o => o.ObservationId);
            e.Property(o => o.ChildId).HasMaxLength(20).IsRequired();
            e.Property(o => o.ObservedState).HasMaxLength(100).IsRequired();
            e.Property(o => o.EnvironmentContext).HasMaxLength(100).IsRequired();
            e.Property(o => o.RecommendedGuidance).HasColumnType("nvarchar(max)");
            e.HasOne(o => o.Child)
              .WithMany(c => c.Observations)
              .HasForeignKey(o => o.ChildId)
              .OnDelete(DeleteBehavior.Cascade);
        });

        base.OnModelCreating(mb);
    }
}
