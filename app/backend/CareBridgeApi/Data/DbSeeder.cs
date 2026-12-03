using CareBridgeApi.Models;

namespace CareBridgeApi.Data;

/// <summary>
/// Seeds fictional demo data (matching the original SQL script) into the database
/// the first time the API starts. Idempotent: only runs when BehaviourTypes is empty.
/// </summary>
public static class DbSeeder
{
    public static void SeedIfEmpty(CareBridgeDbContext db)
    {
        if (db.BehaviourTypes.Any()) return;

        // ---- BehaviourTypes ----
        var behaviours = new[]
        {
            new BehaviourType { BehaviourName = "Agitation", Category = "Emotional", BaseSafetyWeight = 2, Description = "Restlessness, pacing, or visible sensory overload" },
            new BehaviourType { BehaviourName = "Shouting", Category = "Verbal", BaseSafetyWeight = 2, Description = "Raised voice or vocal distress" },
            new BehaviourType { BehaviourName = "Refusing instructions", Category = "Avoidance", BaseSafetyWeight = 1, Description = "Non-compliance or freezing when given demands" },
            new BehaviourType { BehaviourName = "Hitting objects", Category = "Physical", BaseSafetyWeight = 4, Description = "Striking desks, walls, or personal items" },
            new BehaviourType { BehaviourName = "Withdrawal", Category = "Avoidance", BaseSafetyWeight = 1, Description = "Covering ears/face or retreating from interaction" }
        };
        db.BehaviourTypes.AddRange(behaviours);

        // ---- Interventions ----
        var interventions = new[]
        {
            new Intervention { InterventionName = "Quiet environment", Category = "Environmental", Description = "Reduce ambient noise or move to a low-stimulation space" },
            new Intervention { InterventionName = "Familiar activity", Category = "Sensory", Description = "Offer a preferred predictable activity such as sketching or puzzles" },
            new Intervention { InterventionName = "Calm verbal communication", Category = "Communication", Description = "Speak slowly in short, single-step sentences" },
            new Intervention { InterventionName = "Short distraction", Category = "Cognitive", Description = "Redirect focus gently without removing comforting items" }
        };
        db.Interventions.AddRange(interventions);

        // ---- InterventionOutcomes ----
        var outcomes = new[]
        {
            new InterventionOutcome { OutcomeName = "Successful", EffectivenessScore = 1.00m },
            new InterventionOutcome { OutcomeName = "Partially Successful", EffectivenessScore = 0.50m },
            new InterventionOutcome { OutcomeName = "Ineffective", EffectivenessScore = 0.00m },
            new InterventionOutcome { OutcomeName = "Adverse", EffectivenessScore = -1.00m }
        };
        db.InterventionOutcomes.AddRange(outcomes);
        db.SaveChanges();

        // ---- ChildProfiles (Lucas Martin) ----
        var lucas = new ChildProfile
        {
            ChildId = "CHILD-001",
            FirstName = "Lucas",
            LastName = "Martin",
            DateOfBirth = new DateTime(2016, 4, 15),
            PhotoUrl = "/avatars/fictional-child-001.svg",
            CommunicationType = "Verbal (prefers short, single-step sentences)",
            DevelopmentalNotes = "Communication support; sensory sensitivity to sudden noise and unannounced schedule changes.",
            KnownConditions = "Documented sensory processing & emotional regulation support profile (Fictional Demo)",
            KnownTriggersSummary = "Noise, Unexpected changes",
            EmergencyContactRef = "Authorised Carer Reference #EC-104",
            CarePlanReference = "ICP-2026-001",
            IsActive = true
        };
        var emma = new ChildProfile
        {
            ChildId = "CHILD-002",
            FirstName = "Emma",
            LastName = "Laurent",
            DateOfBirth = new DateTime(2017, 9, 22),
            PhotoUrl = "/avatars/fictional-child-002.svg",
            CommunicationType = "Verbal + Visual Timetable Cards",
            DevelopmentalNotes = "Visual predictability during transitions; reassurance when routines shift.",
            KnownConditions = "Documented anxiety & transition support profile (Fictional Demo)",
            KnownTriggersSummary = "Crowded hallways, Unannounced transitions",
            EmergencyContactRef = "Authorised Carer Reference #EC-209",
            CarePlanReference = "ICP-2026-014",
            IsActive = true
        };
        db.ChildProfiles.AddRange(lucas, emma);

        // ---- Incidents for Lucas ----
        var inc1 = new Incident { IncidentCode = "INC-001", ChildId = "CHILD-001", IncidentDate = new DateTime(2026, 12, 2, 10, 15, 0), Context = "School activity", DurationMinutes = 25, Severity = "High", Description = "Room change announced without warning before group task. Lucas shouted and struck the desk surface twice." };
        var inc2 = new Incident { IncidentCode = "INC-002", ChildId = "CHILD-001", IncidentDate = new DateTime(2026, 11, 30, 15, 40, 0), Context = "Transport", DurationMinutes = 15, Severity = "Medium", Description = "Loud vehicle traffic and overlapping voices caused pacing and refusal to board." };
        var inc3 = new Incident { IncidentCode = "INC-003", ChildId = "CHILD-001", IncidentDate = new DateTime(2026, 11, 25, 18, 10, 0), Context = "Home", DurationMinutes = 20, Severity = "Medium", Description = "Became visibly tense during evening transition; raised voice when asked multiple follow-up questions." };
        db.Incidents.AddRange(inc1, inc2, inc3);

        // Emma incident
        var incE1 = new Incident { IncidentCode = "INC-101", ChildId = "CHILD-002", IncidentDate = new DateTime(2026, 12, 1, 9, 0, 0), Context = "School corridor", DurationMinutes = 15, Severity = "Medium", Description = "Sat down near lockers and stopped speaking when assembly started early." };
        db.Incidents.Add(incE1);
        db.SaveChanges();

        // ---- IncidentBehaviours (lookup behaviour IDs by name) ----
        var bAgitation = db.BehaviourTypes.First(b => b.BehaviourName == "Agitation");
        var bShouting = db.BehaviourTypes.First(b => b.BehaviourName == "Shouting");
        var bRefusing = db.BehaviourTypes.First(b => b.BehaviourName == "Refusing instructions");
        var bHitting = db.BehaviourTypes.First(b => b.BehaviourName == "Hitting objects");
        var bWithdrawal = db.BehaviourTypes.First(b => b.BehaviourName == "Withdrawal");

        db.IncidentBehaviours.AddRange(
            new IncidentBehaviour { IncidentId = inc1.IncidentId, BehaviourTypeId = bShouting.BehaviourTypeId },
            new IncidentBehaviour { IncidentId = inc1.IncidentId, BehaviourTypeId = bHitting.BehaviourTypeId },
            new IncidentBehaviour { IncidentId = inc2.IncidentId, BehaviourTypeId = bRefusing.BehaviourTypeId },
            new IncidentBehaviour { IncidentId = inc2.IncidentId, BehaviourTypeId = bAgitation.BehaviourTypeId },
            new IncidentBehaviour { IncidentId = inc3.IncidentId, BehaviourTypeId = bShouting.BehaviourTypeId },
            new IncidentBehaviour { IncidentId = inc3.IncidentId, BehaviourTypeId = bAgitation.BehaviourTypeId },
            new IncidentBehaviour { IncidentId = incE1.IncidentId, BehaviourTypeId = bWithdrawal.BehaviourTypeId },
            new IncidentBehaviour { IncidentId = incE1.IncidentId, BehaviourTypeId = bRefusing.BehaviourTypeId }
        );

        // ---- IncidentTriggers ----
        db.IncidentTriggers.AddRange(
            new IncidentTrigger { IncidentId = inc1.IncidentId, TriggerName = "Unexpected change", IsConfirmed = true, ConfidenceLevel = "Confirmed" },
            new IncidentTrigger { IncidentId = inc2.IncidentId, TriggerName = "Noisy environment", IsConfirmed = true, ConfidenceLevel = "Confirmed" },
            new IncidentTrigger { IncidentId = inc3.IncidentId, TriggerName = "Unknown", IsConfirmed = false, ConfidenceLevel = "Unknown" },
            new IncidentTrigger { IncidentId = incE1.IncidentId, TriggerName = "Unannounced transitions", IsConfirmed = true, ConfidenceLevel = "Confirmed" }
        );

        // ---- IncidentInterventions ----
        var iQuiet = db.Interventions.First(i => i.InterventionName == "Quiet environment");
        var iFamiliar = db.Interventions.First(i => i.InterventionName == "Familiar activity");
        var iCalm = db.Interventions.First(i => i.InterventionName == "Calm verbal communication");
        var iDistraction = db.Interventions.First(i => i.InterventionName == "Short distraction");

        var oSuccess = db.InterventionOutcomes.First(o => o.OutcomeName == "Successful");
        var oPartial = db.InterventionOutcomes.First(o => o.OutcomeName == "Partially Successful");

        db.IncidentInterventions.AddRange(
            new IncidentIntervention { IncidentId = inc1.IncidentId, InterventionId = iQuiet.InterventionId, OutcomeId = oSuccess.OutcomeId, WasSustained = true },
            new IncidentIntervention { IncidentId = inc1.IncidentId, InterventionId = iFamiliar.InterventionId, OutcomeId = oSuccess.OutcomeId, WasSustained = true },
            new IncidentIntervention { IncidentId = inc2.IncidentId, InterventionId = iQuiet.InterventionId, OutcomeId = oSuccess.OutcomeId, WasSustained = true },
            new IncidentIntervention { IncidentId = inc2.IncidentId, InterventionId = iCalm.InterventionId, OutcomeId = oPartial.OutcomeId, WasSustained = true },
            new IncidentIntervention { IncidentId = inc3.IncidentId, InterventionId = iCalm.InterventionId, OutcomeId = oSuccess.OutcomeId, WasSustained = true },
            new IncidentIntervention { IncidentId = inc3.IncidentId, InterventionId = iDistraction.InterventionId, OutcomeId = oSuccess.OutcomeId, WasSustained = true },
            new IncidentIntervention { IncidentId = incE1.IncidentId, InterventionId = iQuiet.InterventionId, OutcomeId = oSuccess.OutcomeId, WasSustained = true }
        );

        // ---- ChildSupportInstructions (DOs & DON'Ts) ----
        db.ChildSupportInstructions.AddRange(
            new ChildSupportInstruction { ChildId = "CHILD-001", InstructionType = "DO", InstructionText = "Speak slowly and calmly using short phrases.", Priority = "Critical", Source = "Clinical Care Plan", ValidatedBy = "Speech & Behaviour Specialist", LastReviewedAt = new DateTime(2026, 11, 20) },
            new ChildSupportInstruction { ChildId = "CHILD-001", InstructionType = "DO", InstructionText = "Reduce surrounding noise when possible or move to a quieter space.", Priority = "Critical", Source = "Clinical Care Plan", ValidatedBy = "Occupational Therapist", LastReviewedAt = new DateTime(2026, 11, 20) },
            new ChildSupportInstruction { ChildId = "CHILD-001", InstructionType = "DO", InstructionText = "Give one instruction at a time and pause for processing.", Priority = "High", Source = "Specialist", ValidatedBy = "Educational Psychologist", LastReviewedAt = new DateTime(2026, 11, 15) },
            new ChildSupportInstruction { ChildId = "CHILD-001", InstructionType = "DONT", InstructionText = "Don't shout back or raise your voice to be heard over him.", Priority = "Critical", Source = "Clinical Care Plan", ValidatedBy = "Behaviour Lead", LastReviewedAt = new DateTime(2026, 11, 20) },
            new ChildSupportInstruction { ChildId = "CHILD-001", InstructionType = "DONT", InstructionText = "Don't make sudden physical contact or grab his arm/shoulder.", Priority = "Critical", Source = "Clinical Care Plan", ValidatedBy = "Safeguarding & Clinical Lead", LastReviewedAt = new DateTime(2026, 11, 20) },
            new ChildSupportInstruction { ChildId = "CHILD-001", InstructionType = "DONT", InstructionText = "Don't overwhelm the child with multiple questions.", Priority = "High", Source = "Parent / Carer", ValidatedBy = "Care Coordinator", LastReviewedAt = new DateTime(2026, 11, 18) },

            new ChildSupportInstruction { ChildId = "CHILD-002", InstructionType = "DO", InstructionText = "Show the visual next-step card before asking her to move rooms.", Priority = "Critical", Source = "Clinical Care Plan", ValidatedBy = "Educational Psychologist", LastReviewedAt = new DateTime(2026, 11, 19) },
            new ChildSupportInstruction { ChildId = "CHILD-002", InstructionType = "DONT", InstructionText = "Don't rush her through crowded doorways.", Priority = "Critical", Source = "Clinical Care Plan", ValidatedBy = "Occupational Therapist", LastReviewedAt = new DateTime(2026, 11, 19) }
        );

        db.SaveChanges();
    }
}
