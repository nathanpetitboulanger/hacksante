using System.Globalization;
using System.Text.Json;
using CareBridgeApi.Models;
using Microsoft.Extensions.Logging;

namespace CareBridgeApi.Data;

/// <summary>
/// Loads <c>Seed/generated/*.json</c> (personas, settings, circle, document statuses, access journal,
/// zones, the 5 family episodes, memory notes) and computes the evening feedback history (spec §5.6).
/// Runs after <see cref="ExcelSeeder"/>: it refers to Excel children, staff and catalogues.
/// Everything here is marked as generated (Source ≠ EXCEL).
/// </summary>
public static class GeneratedSeeder
{
    public const string SourceFamily = "FAMILLE";
    public const string SourceGenerated = "GENERATED";
    public const string SourceSeed = "seed";

    /// <summary>G7: Axel's evening feedback history, 9 → 29 June 2026, from his Excel incidents.</summary>
    private const string FeedbackChildId = "J067";
    private const string FeedbackPersonaId = "nadia";
    private static readonly DateOnly FeedbackFrom = new(2026, 6, 9);
    private static readonly DateOnly FeedbackTo = new(2026, 6, 29);

    public static void Seed(CareBridgeDbContext db, string generatedDir, ILogger logger) =>
        Seed(db, generatedDir, logger, demoNow: null);

    /// <param name="demoNow">Demo clock used for the relative dates (default: the files' <c>demoNow</c>, G12).</param>
    public static void Seed(CareBridgeDbContext db, string generatedDir, ILogger logger, DateTime? demoNow)
    {
        var personasFile = SeedJson.ReadObject(Path.Combine(generatedDir, "personas.json"));
        var geo = SeedJson.ReadObject(Path.Combine(generatedDir, "geo.json"));
        var memory = SeedJson.ReadObject(Path.Combine(generatedDir, "memory.json"));
        var now = demoNow ?? ReadDemoNow(personasFile);

        var personas = SeedPersonas(db, personasFile, now);
        var contacts = SeedCircle(db, personasFile);
        var documents = SeedDocuments(db, personasFile);
        var journal = SeedAccessJournal(db, personasFile, now);
        var zones = SeedZones(db, geo, now);
        var episodes = SeedFamilyEpisodes(db, geo);
        var notes = SeedMemory(db, memory, now);
        db.SaveChanges();

        var feedbacks = SeedFeedbackHistory(db);
        db.SaveChanges();

        logger.LogInformation(
            "GeneratedSeeder: {Personas} personas, {Contacts} circle contacts, {Docs} document statuses, {Journal} access lines, " +
            "{Zones} zones, {Episodes} family episodes, {Notes} memory notes, {Feedbacks} evening feedbacks",
            personas, contacts, documents, journal, zones, episodes, notes, feedbacks);
    }

    private static DateTime ReadDemoNow(JsonElement personasFile) =>
        SeedJson.Str(personasFile, "demoNow") is { } s
        && DateTime.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)
            ? DateTime.SpecifyKind(d, DateTimeKind.Unspecified)
            : new DateTime(2026, 6, 30, 18, 30, 0);

    // ------------------------------------------------------------------------------------------
    // personas.json (G1, G2, G11)
    // ------------------------------------------------------------------------------------------

    private static int SeedPersonas(CareBridgeDbContext db, JsonElement file, DateTime now)
    {
        var order = 0;
        foreach (var p in file.GetProperty("personas").EnumerateArray())
        {
            var id = SeedJson.Str(p, "id") ?? throw new InvalidDataException("personas.json: id manquant");
            var childIds = p.TryGetProperty("childIds", out var ids) && ids.ValueKind == JsonValueKind.Array
                ? string.Join(';', ids.EnumerateArray().Select(x => x.GetString()))
                : null;
            var trainingLevel = SeedJson.Str(p, "trainingLevel") ?? "novice";

            db.Personas.Add(new Persona
            {
                PersonaId = id,
                FirstName = SeedJson.Str(p, "firstName") ?? id,
                RoleLabel = SeedJson.Str(p, "roleLabel") ?? "",
                Tagline = SeedJson.Str(p, "tagline"),
                Audience = SeedJson.Str(p, "audience") ?? "parent",
                TrainingLevel = trainingLevel,
                AvatarSeed = SeedJson.Str(p, "avatarSeed") ?? id,
                StaffId = SeedJson.Str(p, "excelStaffId"),
                ChildIds = string.IsNullOrEmpty(childIds) ? null : childIds,
                DefaultChildId = SeedJson.Str(p, "defaultChildId"),
                SortOrder = order++,
                Phone = SeedJson.Str(p, "phone"),
            });

            if (p.TryGetProperty("settings", out var s) && s.ValueKind == JsonValueKind.Object)
            {
                var consents = s.TryGetProperty("consents", out var c) ? c : default;
                db.PersonaSettings.Add(new PersonaSettings
                {
                    PersonaId = id,
                    TrainingLevel = SeedJson.Str(s, "trainingLevel") ?? trainingLevel,
                    LargeText = SeedJson.Bool(s, "largeText"),
                    ReducedMotion = SeedJson.Bool(s, "reducedMotion"),
                    LegibleFont = SeedJson.Bool(s, "legibleFont"),
                    ConsentAudio = SeedJson.Bool(consents, "audio"),
                    ConsentLocation = SeedJson.Bool(consents, "location"),
                    ConsentShareCircle = SeedJson.Bool(consents, "shareCircle"),
                    ConsentImageRights = SeedJson.Bool(consents, "imageRights"),
                    UpdatedAt = now,
                });
            }
        }
        return order;
    }

    private static int SeedCircle(CareBridgeDbContext db, JsonElement file)
    {
        if (!file.TryGetProperty("circle", out var circle) || circle.ValueKind != JsonValueKind.Object) return 0;
        var count = 0;
        foreach (var child in circle.EnumerateObject())
        {
            foreach (var c in child.Value.EnumerateArray())
            {
                db.CircleContacts.Add(new CircleContact
                {
                    ChildId = child.Name,
                    Name = SeedJson.Str(c, "name") ?? "",
                    Relation = SeedJson.Str(c, "relation") ?? "",
                    Phone = SeedJson.Str(c, "phone") ?? "",
                    NotifyOnCrisis = SeedJson.Bool(c, "notifyOnCrisis"),
                    CallIfNoFeedback = SeedJson.Bool(c, "callIfNoFeedback"),
                    Order = SeedJson.Int(c, "order") ?? count + 1,
                    StaffId = SeedJson.Str(c, "staffId"),
                    PersonaId = SeedJson.Str(c, "personaId"),
                    Source = SeedJson.Str(c, "source") ?? SourceGenerated,
                });
                count++;
            }
        }
        return count;
    }

    /// <summary>G11: image rights status and stay-contract end date on the children of the personas.</summary>
    private static int SeedDocuments(CareBridgeDbContext db, JsonElement file)
    {
        if (!file.TryGetProperty("documents", out var docs) || docs.ValueKind != JsonValueKind.Object) return 0;
        var count = 0;
        foreach (var d in docs.EnumerateObject())
        {
            var child = db.ChildProfiles.Find(d.Name);
            if (child is null) continue;
            var contract = d.Value.TryGetProperty("contratSejour", out var cs) ? cs : default;
            var image = d.Value.TryGetProperty("droitImage", out var di) ? di : default;
            child.ImageRightsStatus = SeedJson.Str(image, "status");
            child.StayContractEndOn = SeedJson.Str(contract, "validUntil") is { } until
                ? DateOnly.ParseExact(until, "yyyy-MM-dd", CultureInfo.InvariantCulture)
                : null;
            db.Entry(child).State = Microsoft.EntityFrameworkCore.EntityState.Modified;
            count++;
        }
        return count;
    }

    private static int SeedAccessJournal(CareBridgeDbContext db, JsonElement file, DateTime now)
    {
        if (!file.TryGetProperty("accessJournal", out var lines) || lines.ValueKind != JsonValueKind.Array) return 0;
        var count = 0;
        foreach (var l in lines.EnumerateArray())
        {
            var actor = l.TryGetProperty("actor", out var a) ? a : default;
            db.AccessLog.Add(new AccessLogEntry
            {
                PersonaId = SeedJson.Str(actor, "personaId"),
                ChildId = SeedJson.Str(l, "childId"),
                At = now.AddMinutes(-(SeedJson.Int(l, "minutesBeforeDemoNow") ?? 0)),
                Text = SeedJson.Str(l, "text") ?? "",
            });
            count++;
        }
        return count;
    }

    // ------------------------------------------------------------------------------------------
    // geo.json (G5, G6)
    // ------------------------------------------------------------------------------------------

    private static int SeedZones(CareBridgeDbContext db, JsonElement geo, DateTime now)
    {
        if (!geo.TryGetProperty("zones", out var zones) || zones.ValueKind != JsonValueKind.Array) return 0;
        var count = 0;
        foreach (var z in zones.EnumerateArray())
        {
            db.Zones.Add(new Zone
            {
                ChildId = SeedJson.Str(z, "childId"),
                Label = SeedJson.Str(z, "label") ?? "",
                Kind = SeedJson.Str(z, "kind") ?? "calm",
                Lat = SeedJson.Dbl(z, "lat") ?? 0,
                Lng = SeedJson.Dbl(z, "lng") ?? 0,
                RadiusM = SeedJson.Dbl(z, "radiusM") ?? 80,
                Note = SeedJson.Str(z, "note"),
                Source = SeedJson.Str(z, "source") ?? SourceSeed,
                CreatedAt = now.Date.AddDays(-30),
            });
            count++;
        }
        return count;
    }

    /// <summary>G6: the 5 home episodes, same columns as the Excel incidents, Source = FAMILLE, with junctions.</summary>
    private static int SeedFamilyEpisodes(CareBridgeDbContext db, JsonElement geo)
    {
        if (!geo.TryGetProperty("familyEpisodes", out var episodes)) return 0;
        var catalog = IncidentCatalog.Load(db);
        var count = 0;
        foreach (var row in SeedJson.Rows(episodes))
        {
            var incident = ExcelSeeder.MapIncident(row, row.Str("Source") ?? SourceFamily, catalog);
            incident.Lat = row.Dbl("lat");
            incident.Lng = row.Dbl("lng");
            incident.PlaceLabel = row.Str("lieu_label");
            incident.ResponderLabel = row.Str("responder_label");
            MarkReviewedByReferent(db, incident);
            db.Incidents.Add(incident);
            count++;
        }
        return count;
    }

    /// <summary>
    /// The seeded home episodes belong to the history: the child's referent already read them the next morning
    /// (P1-4), so only episodes noted live during the demo wait in her « À relire » list.
    /// </summary>
    private static void MarkReviewedByReferent(CareBridgeDbContext db, Incident incident)
    {
        var child = db.ChildProfiles.Local.FirstOrDefault(c => c.ChildId == incident.ChildId);
        var referent = child?.ReferentId is null ? null
            : db.StaffMembers.Local.FirstOrDefault(m => m.StaffId == child.ReferentId);
        if (referent is null) return;
        incident.ReviewedBy = referent.FirstName;
        incident.ReviewedAt = incident.IncidentDate.Date.AddDays(1).AddHours(9);
    }

    // ------------------------------------------------------------------------------------------
    // memory.json (G10)
    // ------------------------------------------------------------------------------------------

    private static int SeedMemory(CareBridgeDbContext db, JsonElement memory, DateTime now)
    {
        if (!memory.TryGetProperty("notes", out var notes) || notes.ValueKind != JsonValueKind.Array) return 0;
        var count = 0;
        foreach (var n in notes.EnumerateArray())
        {
            db.MemoryNotes.Add(new MemoryNote
            {
                ChildId = SeedJson.Str(n, "childId") ?? "",
                Text = SeedJson.Str(n, "text") ?? "",
                Kind = SeedJson.Str(n, "kind") ?? "parent",
                Source = SeedJson.Str(n, "source") ?? "",
                PersonaId = SeedJson.Str(n, "authorPersonaId"),
                Pinned = SeedJson.Bool(n, "pinned"),
                CreatedAt = now.AddDays(-(SeedJson.Int(n, "daysBeforeDemoNow") ?? 0)),
            });
            count++;
        }
        return count;
    }

    // ------------------------------------------------------------------------------------------
    // G7: evening feedback history (computed, deterministic)
    // ------------------------------------------------------------------------------------------

    /// <summary>
    /// Axel's evening feedbacks from 9 to 29 June 2026, derived from his Excel incidents (§5.6 G7).
    /// Mood scale: 1 (très bien) … 5 (très difficile).
    /// <list type="bullet">
    /// <item>Open day with an Excel incident: mood 4 (5 if PASSAGE_A_LACTE), tired = incident slot(s) + S7,
    /// low moment small (big if PASSAGE_A_LACTE) at the incident slot.</item>
    /// <item>Other open days: mood 2 and 3 alternately; tired S6 on Fridays.</item>
    /// <item>Sundays: tag DEC_RETOUR_WE (back to the DITEP tomorrow), tired S8.</item>
    /// <item>Saturdays and closed days: no feedback.</item>
    /// </list>
    /// </summary>
    private static int SeedFeedbackHistory(CareBridgeDbContext db)
    {
        var openDays = db.CalendarDays
            .Where(d => d.Date >= FeedbackFrom && d.Date <= FeedbackTo && d.Status == "OUVERT")
            .Select(d => d.Date)
            .ToHashSet();
        var incidentsByDay = db.Incidents
            .Where(i => i.ChildId == FeedbackChildId && i.Source == ExcelSeeder.SourceExcel)
            .Select(i => new { i.IncidentDate, i.Slot, i.Outcome })
            .ToList()
            .Select(i => new { Date = DateOnly.FromDateTime(i.IncidentDate), i.IncidentDate, i.Slot, i.Outcome })
            .Where(i => i.Date >= FeedbackFrom && i.Date <= FeedbackTo)
            .GroupBy(i => i.Date)
            .ToDictionary(g => g.Key, g => g.OrderBy(i => i.IncidentDate).ToList());

        var count = 0;
        var quietDayIndex = 0;
        for (var date = FeedbackFrom; date <= FeedbackTo; date = date.AddDays(1))
        {
            var feedback = new EveningFeedback
            {
                ChildId = FeedbackChildId,
                PersonaId = FeedbackPersonaId,
                Date = date,
                Sleep = "good",
                LowMoment = "none",
                ViaVoice = false,
                CreatedAt = date.ToDateTime(new TimeOnly(20, 45)),
                Source = SourceGenerated,
            };

            if (date.DayOfWeek == DayOfWeek.Sunday)
            {
                feedback.Mood = 3;
                feedback.TiredSlots = "S8";
                feedback.Tags = "DEC_RETOUR_WE";
                feedback.Sleep = "medium";
            }
            else if (openDays.Contains(date) && incidentsByDay.TryGetValue(date, out var incidents))
            {
                var brokeOut = incidents.Any(i => i.Outcome == "PASSAGE_A_LACTE");
                var worst = incidents.FirstOrDefault(i => i.Outcome == "PASSAGE_A_LACTE") ?? incidents[0];
                feedback.Mood = brokeOut ? 5 : 4;
                feedback.TiredSlots = string.Join(';', incidents.Select(i => i.Slot).Where(s => s != null).Append("S7").Distinct());
                feedback.LowMoment = brokeOut ? "big" : "small";
                feedback.LowSlot = worst.Slot;
                feedback.Sleep = brokeOut ? "bad" : "medium";
            }
            else if (openDays.Contains(date))
            {
                feedback.Mood = quietDayIndex++ % 2 == 0 ? 2 : 3;
                if (date.DayOfWeek == DayOfWeek.Friday) feedback.TiredSlots = "S6";
            }
            else
            {
                continue; // Saturday or closed day
            }

            db.EveningFeedbacks.Add(feedback);
            count++;
        }
        return count;
    }
}
