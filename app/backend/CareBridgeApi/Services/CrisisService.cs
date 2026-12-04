using System.Text.Json;
using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Services;

/// <summary>
/// Veille: mocked crisis sessions (state machine, mock analysis from crisis-script.json, journal → incident)
/// and the child's circle of contacts (spec §4.4). Owner: task B4.
/// </summary>
public interface ICrisisService
{
    Task<CrisisSessionDto> StartAsync(string childId, CrisisSessionCreateDto request, CancellationToken ct = default);

    /// <summary>Child of a session (for the access check), null when unknown.</summary>
    Task<string?> GetSessionChildIdAsync(int sessionId, CancellationToken ct = default);

    /// <summary>"Je gère". Null when the session does not exist.</summary>
    Task<CrisisAckDto?> AcknowledgeAsync(int sessionId, CancellationToken ct = default);

    /// <summary>No feedback after the delay: ring the first circle contact (mock).</summary>
    Task<CrisisEscalationDto?> EscalateAsync(int sessionId, CancellationToken ct = default);

    /// <summary>"C'est redescendu": transcript, summary and journal draft.</summary>
    Task<CrisisAnalysisDto?> EndAsync(int sessionId, CancellationToken ct = default);

    /// <summary>Human-validated draft → Incident (Source = APP).</summary>
    Task<EpisodeDto?> SaveJournalAsync(int sessionId, EpisodeDraftDto draft, CancellationToken ct = default);

    Task<List<ContactDto>> GetCircleAsync(string childId, CancellationToken ct = default);

    Task<List<ContactDto>> SaveCircleAsync(string childId, List<ContactDto> contacts, CancellationToken ct = default);
}

/// <summary>A transition the state machine refuses (→ 409) or an invalid body (→ 400), with a French message.</summary>
public sealed class CrisisRequestException : Exception
{
    public CrisisRequestException(int status, string message) : base(message) => Status = status;
    public int Status { get; }
}

/// <summary>Session states (CrisisSession.Status), spec §4.4.</summary>
public static class CrisisStates
{
    public const string Recording = "recording";
    public const string Acknowledged = "acknowledged";
    public const string Calling = "calling";
    public const string Ended = "ended";
    public const string Saved = "saved";
}

public class CrisisService : ICrisisService
{
    private static readonly string[] Outcomes = { "DESESCALADE_REUSSIE", "CRISE_SANS_ATTEINTE", "PASSAGE_A_LACTE" };

    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;
    private readonly IConfiguration _config;
    private readonly IInsightsService _insights;

    public CrisisService(CareBridgeDbContext db, IClock clock, Vocab vocab, PersonaContext persona, IConfiguration config,
        IInsightsService insights)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _persona = persona;
        _config = config;
        _insights = insights;
    }

    /// <summary>"Je gère" countdown: <c>Demo:AckSeconds</c> (default 20; real product: 180).</summary>
    protected int AckSeconds => _config.GetValue("Demo:AckSeconds", 20);

    // ------------------------------------------------------------------
    // State machine
    // ------------------------------------------------------------------

    public async Task<CrisisSessionDto> StartAsync(string childId, CrisisSessionCreateDto request, CancellationToken ct = default)
    {
        var simulate = (request.Simulate ?? "benign").Trim().ToLowerInvariant();
        if (simulate is not ("benign" or "severe"))
            throw new CrisisRequestException(400, "Simulation inconnue : choisissez « benign » ou « severe ».");
        var source = (request.Source ?? "manual").Trim().ToLowerInvariant();
        if (source is not ("detector" or "manual")) source = "manual";

        var script = CrisisScript.Value;
        var session = new CrisisSession
        {
            ChildId = childId,
            PersonaId = _persona.PersonaId,
            Source = source,
            Simulate = simulate,
            Severity = simulate,
            SeverityReason = script.Severity.TryGetValue(simulate, out var sev) ? sev.Reason : null,
            Status = CrisisStates.Recording,
            StartedAt = _clock.LiveNow,
            Lat = request.Lat,
            Lng = request.Lng,
            ZoneId = request.ZoneId,
        };
        _db.CrisisSessions.Add(session);
        await _db.SaveChangesAsync(ct);

        var circle = await LoadCircleAsync(childId, ct);
        return new CrisisSessionDto
        {
            Id = session.Id,
            StartedAt = session.StartedAt,
            Severity = session.Severity,
            SeverityReason = session.SeverityReason ?? string.Empty,
            Recording = true,
            Notified = circle.Where(c => c.Contact.NotifyOnCrisis && !IsMe(c)).Select(c => c.Contact).ToList(),
            AckDeadlineSeconds = AckSeconds,
        };
    }

    public async Task<string?> GetSessionChildIdAsync(int sessionId, CancellationToken ct = default) =>
        await _db.CrisisSessions.AsNoTracking().Where(s => s.Id == sessionId).Select(s => s.ChildId).FirstOrDefaultAsync(ct);

    public async Task<CrisisAckDto?> AcknowledgeAsync(int sessionId, CancellationToken ct = default)
    {
        var s = await _db.CrisisSessions.FirstOrDefaultAsync(x => x.Id == sessionId, ct);
        if (s is null) return null;
        if (s.Status is CrisisStates.Ended or CrisisStates.Saved)
            throw new CrisisRequestException(409, "Cette veille est déjà terminée.");
        if (s.AcknowledgedAt is null)
        {
            s.AcknowledgedAt = _clock.LiveNow;
            s.Status = CrisisStates.Acknowledged;
            await _db.SaveChangesAsync(ct);
        }
        return new CrisisAckDto { AcknowledgedAt = s.AcknowledgedAt.Value };
    }

    public async Task<CrisisEscalationDto?> EscalateAsync(int sessionId, CancellationToken ct = default)
    {
        var s = await _db.CrisisSessions.FirstOrDefaultAsync(x => x.Id == sessionId, ct);
        if (s is null) return null;
        if (s.Status is CrisisStates.Ended or CrisisStates.Saved)
            throw new CrisisRequestException(409, "Cette veille est déjà terminée.");
        if (s.Status == CrisisStates.Acknowledged)
            throw new CrisisRequestException(409, "Vous avez indiqué gérer la situation : personne n'est appelé.");

        // Persona-aware (§4.4): the first contact by order with callIfNoFeedback, never the current user.
        // For Nadia that is Mamie Jo; for the driver or the referent it is the parent.
        var circle = await LoadCircleAsync(s.ChildId, ct);
        var others = circle.Where(c => !IsMe(c)).ToList();
        var calling = others.FirstOrDefault(c => c.Contact.CallIfNoFeedback)
                      ?? others.FirstOrDefault(c => c.Contact.NotifyOnCrisis)
                      ?? others.FirstOrDefault();
        if (calling is null)
            throw new CrisisRequestException(409, "Aucun proche à appeler n'est enregistré dans le cercle.");

        if (s.Status != CrisisStates.Calling)
        {
            s.Status = CrisisStates.Calling;
            s.EscalatedAt = _clock.LiveNow;
            await _db.SaveChangesAsync(ct);
        }

        return new CrisisEscalationDto
        {
            Calling = calling.Contact,
            Reason = $"Pas de nouvelles depuis {Delay(AckSeconds)}. Relais appelle {calling.Contact.Name}.",
        };
    }

    public async Task<CrisisAnalysisDto?> EndAsync(int sessionId, CancellationToken ct = default)
    {
        var s = await _db.CrisisSessions.FirstOrDefaultAsync(x => x.Id == sessionId, ct);
        if (s is null) return null;
        if (s.EndedAt is null)
        {
            s.EndedAt = _clock.LiveNow;
            if (s.Status != CrisisStates.Saved) s.Status = CrisisStates.Ended;
            await _db.SaveChangesAsync(ct);
        }

        var child = await _db.ChildProfiles.AsNoTracking().FirstOrDefaultAsync(c => c.ChildId == s.ChildId, ct);
        var script = CrisisScript.Value;
        var adapt = Adapter(child, script.ChildFirstName);
        var d = script.Draft;
        return new CrisisAnalysisDto
        {
            // The analysis is a mock of the (mock) recording: the script's duration matches the draft's minutes.
            DurationSeconds = script.DurationSeconds,
            Transcript = script.Transcript
                .Select(t => new TranscriptLineDto { At = t.AtSeconds, Speaker = t.Speaker, Text = adapt(t.Text, false) })
                .ToList(),
            Summary = adapt(script.Summary, true),
            Draft = new EpisodeDraftDto
            {
                TriggerCode = d.TriggerCode,
                SignCodes = d.SignCodes.ToList(),
                StrategyCodes = d.StrategyCodes.ToList(),
                HelpedCodes = d.HelpedCodes.ToList(),
                Outcome = d.Outcome,
                TypeCode = d.TypeCode,
                Minutes = d.Minutes,
                PlaceLabel = d.PlaceLabel,
                // Location: the one sent with the session (consented), else the scripted home for the demo child.
                Lat = s.Lat ?? (s.ChildId == script.ChildId ? d.Lat : null),
                Lng = s.Lng ?? (s.ChildId == script.ChildId ? d.Lng : null),
            },
            ConfidenceNote = script.ConfidenceNote,
        };
    }

    public async Task<EpisodeDto?> SaveJournalAsync(int sessionId, EpisodeDraftDto draft, CancellationToken ct = default)
    {
        var s = await _db.CrisisSessions.FirstOrDefaultAsync(x => x.Id == sessionId, ct);
        if (s is null) return null;

        // Idempotent: a second tap on "Enregistrer" returns the episode already saved.
        if (s.IncidentId is int existingId) return await EpisodeAsync(s.ChildId, existingId, ct);

        if (draft is null) throw new CrisisRequestException(400, "Le journal est vide.");
        var outcome = (draft.Outcome ?? string.Empty).Trim().ToUpperInvariant();
        if (!Outcomes.Contains(outcome))
            throw new CrisisRequestException(400, "Indiquez comment ça s'est terminé.");

        var child = await _db.ChildProfiles.AsNoTracking().FirstOrDefaultAsync(c => c.ChildId == s.ChildId, ct)
                    ?? throw new CrisisRequestException(404, "Enfant introuvable.");
        var persona = _persona.Persona;

        string? Known(string? code, string family) =>
            !string.IsNullOrWhiteSpace(code) && _vocab.Find(code.Trim(), family) is not null ? code.Trim() : null;
        var trigger = Known(draft.TriggerCode, "DECLENCHEUR");
        var signs = (draft.SignCodes ?? new()).Select(c => Known(c, "SIGNE_PRECURSEUR")).OfType<string>().Distinct().ToList();
        var helped = (draft.HelpedCodes ?? new()).Select(c => Known(c, "DESESCALADE")).OfType<string>().Distinct().ToList();
        var strategies = (draft.StrategyCodes ?? new()).Select(c => Known(c, "DESESCALADE")).OfType<string>()
            .Concat(helped).Distinct().ToList();
        var type = Known(draft.TypeCode, "TYPE_VIOLENCE") ?? CrisisScript.Value.Draft.TypeCode;
        var minutes = Math.Clamp(draft.Minutes, 0, 600);

        // When it happened: the start of the recording (live demo time, sorts after the seeded episodes).
        var when = s.StartedAt;
        var date = DateOnly.FromDateTime(when);
        var placeLabel = string.IsNullOrWhiteSpace(draft.PlaceLabel) ? null : draft.PlaceLabel.Trim();
        var place = placeLabel is null
            ? null
            : (await _db.Places.AsNoTracking().ToListAsync(ct)).FirstOrDefault(p =>
                string.Equals(p.Label, placeLabel, StringComparison.OrdinalIgnoreCase)
                || string.Equals(p.LabelSimple, placeLabel, StringComparison.OrdinalIgnoreCase));

        var gravity = outcome switch
        {
            "PASSAGE_A_LACTE" => s.Severity == "severe" ? 3 : 2,
            "CRISE_SANS_ATTEINTE" => 1,
            _ => 0,
        };
        var staff = persona?.StaffId is null ? null
            : await _db.StaffMembers.AsNoTracking().FirstOrDefaultAsync(m => m.StaffId == persona.StaffId, ct);
        var appCount = await _db.Incidents.CountAsync(i => i.Source == "APP", ct);
        var code = $"APP{appCount + 1:0000}";
        while (await _db.Incidents.AnyAsync(i => i.IncidentCode == code, ct)) code = $"APP{++appCount + 1:0000}";

        var incident = new Incident
        {
            IncidentCode = code,
            ChildId = s.ChildId,
            IncidentDate = when,
            Context = placeLabel is null ? "Noté avec la veille de Relais" : $"Noté avec la veille de Relais · {placeLabel}",
            DurationMinutes = minutes,
            Severity = gravity switch { 0 => "Low", 1 => "Medium", _ => "High" },
            Description = $"Épisode noté par {persona?.FirstName ?? "un proche"} avec la veille de Relais, "
                          + "à partir d'un brouillon préparé par IA puis vérifié.",
            RecordedByRole = persona?.Audience switch
            {
                Audiences.Parent => "PARENT",
                Audiences.Transport => "TRANSPORT",
                _ => staff?.Role ?? "PRO",
            },
            CreatedAt = _clock.LiveNow,
            Weekday = RelaisPhrases.Weekday(date),
            Month = date.ToString("yyyy-MM"),
            UnitId = child.UnitId,
            Slot = RelaisPhrases.SlotFor(TimeOnly.FromDateTime(when)),
            PlaceId = place?.PlaceId,
            ResponderId = staff?.StaffId,
            ResponderLabel = staff is null && persona is not null
                ? $"{persona.FirstName} ({RelaisPhrases.LowerFirst(persona.RoleLabel)})"
                : null,
            ResponderKnowsChild = true,
            TriggerCode = trigger ?? "NON_IDENTIFIE",
            SignCodes = signs.Count == 0 ? null : string.Join(';', signs),
            DeescalationAttempted = strategies.Count > 0,
            StrategyCodes = strategies.Count == 0 ? null : string.Join(';', strategies),
            Outcome = outcome,
            ViolenceType = type,
            ActingOut = outcome == "PASSAGE_A_LACTE",
            Gravity = gravity,
            // The circle (family included) was told by the app.
            FamilyInformed = true,
            Source = "APP",
            PlaceLabel = placeLabel,
            Lat = draft.Lat ?? s.Lat,
            Lng = draft.Lng ?? s.Lng,
            CrisisSessionId = s.Id,
        };
        await AddJunctionsAsync(incident, trigger, strategies, type, outcome, ct);
        _db.Incidents.Add(incident);

        s.Status = CrisisStates.Saved;
        s.EndedAt ??= _clock.LiveNow;
        await _db.SaveChangesAsync(ct);
        s.IncidentId = incident.IncidentId;
        await _db.SaveChangesAsync(ct);

        return await EpisodeAsync(s.ChildId, incident.IncidentId, ct);
    }

    /// <summary>The colleague's junction tables, as the Excel seeder fills them (§5.3), so his analytics count it too.</summary>
    private async Task AddJunctionsAsync(Incident incident, string? trigger, List<string> strategies, string type, string outcome, CancellationToken ct)
    {
        var behaviour = await _db.BehaviourTypes.FirstOrDefaultAsync(b => b.Code == type, ct);
        if (behaviour is not null)
            incident.IncidentBehaviours.Add(new IncidentBehaviour { BehaviourTypeId = behaviour.BehaviourTypeId });

        // Same shape as ExcelSeeder: the Excel (expert) label of the trigger.
        if (trigger is not null)
        {
            var label = _vocab.Find(trigger, "DECLENCHEUR")?.Label ?? trigger;
            incident.IncidentTriggers.Add(new IncidentTrigger
            {
                TriggerName = label.Length > 150 ? label[..150] : label,
                IsConfirmed = true,
                ConfidenceLevel = "Confirmed",
            });
        }

        if (strategies.Count == 0) return;
        var outcomeName = outcome switch
        {
            "DESESCALADE_REUSSIE" => "Successful",
            "CRISE_SANS_ATTEINTE" => "Partially Successful",
            _ => "Ineffective",
        };
        var outcomeRow = await _db.InterventionOutcomes.FirstOrDefaultAsync(o => o.OutcomeName == outcomeName, ct);
        if (outcomeRow is null) return;
        var interventions = await _db.Interventions.Where(i => i.Code != null && strategies.Contains(i.Code)).ToListAsync(ct);
        foreach (var i in interventions)
            incident.IncidentInterventions.Add(new IncidentIntervention
            {
                InterventionId = i.InterventionId,
                OutcomeId = outcomeRow.OutcomeId,
                WasSustained = outcomeName == "Successful",
            });
    }

    /// <summary>The saved episode as B2 renders it; a minimal mapping of our own when B2's episodes are not available.</summary>
    private async Task<EpisodeDto?> EpisodeAsync(string childId, int incidentId, CancellationToken ct)
    {
        try
        {
            var all = await _insights.GetEpisodesAsync(childId, new EpisodeQuery { Source = "APP" }, ct);
            var found = all.FirstOrDefault(e => e.Id == incidentId);
            if (found is not null) return found;
        }
        catch (NotImplementedException)
        {
            // B2 not merged yet: fall through.
        }

        var i = await _db.Incidents.AsNoTracking().FirstOrDefaultAsync(x => x.IncidentId == incidentId, ct);
        if (i is null) return null;
        var helpedOutcome = i.Outcome == "DESESCALADE_REUSSIE";
        var outcome = _vocab.Find(i.Outcome, "EVOLUTION");
        return new EpisodeDto
        {
            Id = i.IncidentId,
            Code = i.IncidentCode,
            Date = DateOnly.FromDateTime(i.IncidentDate),
            Time = i.IncidentDate.ToString("HH:mm"),
            WeekdayLabel = i.Weekday ?? RelaisPhrases.Weekday(DateOnly.FromDateTime(i.IncidentDate)),
            Slot = i.Slot,
            Place = i.PlaceId is null
                ? (i.PlaceLabel is null ? null : new CodeDto
                {
                    Code = "HORS_DITEP",
                    Label = i.PlaceLabel,
                    Icon = i.PlaceLabel.Contains("maison", StringComparison.OrdinalIgnoreCase) ? "house" : "map-pin",
                })
                : _vocab.Place(i.PlaceId),
            Source = i.Source,
            Trigger = i.TriggerCode is null ? null : _vocab.Code(i.TriggerCode, "DECLENCHEUR"),
            Signs = _vocab.Codes(i.SignCodes, "SIGNE_PRECURSEUR"),
            Tried = PersonaContext.SplitCodes(i.StrategyCodes).Select(c =>
            {
                var code = _vocab.Code(c, "DESESCALADE");
                return new TriedCodeDto { Code = code.Code, Label = code.Label, Icon = code.Icon, Helped = helpedOutcome };
            }).ToList(),
            Outcome = new ToneCodeDto
            {
                Code = i.Outcome ?? string.Empty,
                Label = _vocab.Label(i.Outcome, "EVOLUTION"),
                Icon = outcome?.Icon,
                Tone = outcome?.Tone ?? "neutral",
            },
            Type = _vocab.Code(i.ViolenceType ?? string.Empty, "TYPE_VIOLENCE"),
            Minutes = i.DurationMinutes,
            Gravity = i.Gravity ?? 0,
            Summary = i.Context,
            Narrative = _persona.IsTransport ? null : i.Description,
            FamilyInformed = i.FamilyInformed ?? false,
            Lat = i.Lat,
            Lng = i.Lng,
        };
    }

    // ------------------------------------------------------------------
    // Circle
    // ------------------------------------------------------------------

    private sealed record CircleEntry(ContactDto Contact, string? PersonaId);

    private bool IsMe(CircleEntry c) =>
        _persona.PersonaId is not null && string.Equals(c.PersonaId, _persona.PersonaId, StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// Stored circle, ordered. A child without a stored circle gets a default one built from the Excel:
    /// the referent (equipe) and the DITEP switchboard (ids 0, not stored until a PUT).
    /// </summary>
    private async Task<List<CircleEntry>> LoadCircleAsync(string childId, CancellationToken ct)
    {
        var rows = await _db.CircleContacts.AsNoTracking()
            .Where(c => c.ChildId == childId)
            .OrderBy(c => c.Order).ThenBy(c => c.Id)
            .ToListAsync(ct);
        if (rows.Count > 0) return rows.Select(r => new CircleEntry(ToDto(r), r.PersonaId)).ToList();

        var defaults = new List<CircleEntry>();
        var child = await _db.ChildProfiles.AsNoTracking().FirstOrDefaultAsync(c => c.ChildId == childId, ct);
        var referent = child?.ReferentId is null ? null
            : await _db.StaffMembers.AsNoTracking().FirstOrDefaultAsync(s => s.StaffId == child.ReferentId, ct);
        if (referent is not null)
        {
            var referentPersona = await _db.Personas.AsNoTracking()
                .Where(p => p.StaffId == referent.StaffId).Select(p => p.PersonaId).FirstOrDefaultAsync(ct);
            var female = string.Equals(referent.Gender, "F", StringComparison.OrdinalIgnoreCase);
            defaults.Add(new CircleEntry(new ContactDto
            {
                Name = referent.FirstName,
                Relation = female ? "Sa référente au DITEP" : "Son référent au DITEP",
                Phone = "06 00 00 00 01",
                NotifyOnCrisis = true,
                CallIfNoFeedback = true,
                Order = 1,
            }, referentPersona));
        }
        defaults.Add(new CircleEntry(new ContactDto
        {
            Name = "DITEP " + RelaisPhrases.Quote("Les Crêtes"),
            Relation = "Standard de l'établissement",
            Phone = "06 00 00 00 04",
            NotifyOnCrisis = false,
            CallIfNoFeedback = true,
            Order = defaults.Count + 1,
        }, null));
        return defaults;
    }

    private static ContactDto ToDto(CircleContact c) => new()
    {
        Id = c.Id,
        Name = c.Name,
        Relation = c.Relation,
        Phone = c.Phone,
        NotifyOnCrisis = c.NotifyOnCrisis,
        CallIfNoFeedback = c.CallIfNoFeedback,
        Order = c.Order,
    };

    public async Task<List<ContactDto>> GetCircleAsync(string childId, CancellationToken ct = default) =>
        (await LoadCircleAsync(childId, ct)).Select(c => c.Contact).ToList();

    /// <summary>Replaces the circle with the given list (order = position, or the given order when set).</summary>
    public async Task<List<ContactDto>> SaveCircleAsync(string childId, List<ContactDto> contacts, CancellationToken ct = default)
    {
        contacts ??= new();
        if (contacts.Any(c => string.IsNullOrWhiteSpace(c.Name)))
            throw new CrisisRequestException(400, "Chaque proche doit avoir un nom.");
        if (contacts.Count > 12)
            throw new CrisisRequestException(400, "Le cercle compte au plus 12 personnes.");

        var existing = await _db.CircleContacts.Where(c => c.ChildId == childId).ToListAsync(ct);
        var byId = existing.ToDictionary(c => c.Id);
        var keep = new HashSet<int>();
        var ordered = contacts
            .Select((c, index) => (c, index))
            .OrderBy(x => x.c.Order > 0 ? x.c.Order : int.MaxValue).ThenBy(x => x.index)
            .Select(x => x.c)
            .ToList();

        for (var n = 0; n < ordered.Count; n++)
        {
            var dto = ordered[n];
            if (dto.Id > 0 && byId.TryGetValue(dto.Id, out var row))
            {
                keep.Add(row.Id);
            }
            else
            {
                row = new CircleContact { ChildId = childId, Source = "user" };
                _db.CircleContacts.Add(row);
            }
            row.Name = dto.Name.Trim();
            row.Relation = (dto.Relation ?? string.Empty).Trim();
            row.Phone = (dto.Phone ?? string.Empty).Trim();
            row.NotifyOnCrisis = dto.NotifyOnCrisis;
            row.CallIfNoFeedback = dto.CallIfNoFeedback;
            row.Order = n + 1;
        }
        _db.CircleContacts.RemoveRange(existing.Where(c => !keep.Contains(c.Id)));
        await _db.SaveChangesAsync(ct);
        return await GetCircleAsync(childId, ct);
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    private static string Delay(int seconds) =>
        seconds >= 60 && seconds % 60 == 0
            ? (seconds / 60 == 1 ? "1 minute" : $"{seconds / 60} minutes")
            : $"{seconds} secondes";

    /// <summary>
    /// The script is written for Axel; for another child, swap the first name and, for a girl, the agreements
    /// used in the summary ("s'est tu" → "s'est tue", "il s'est apaisé" → "elle s'est apaisée").
    /// </summary>
    private static Func<string, bool, string> Adapter(ChildProfile? child, string scriptName)
    {
        if (child is null || string.Equals(child.FirstName, scriptName, StringComparison.Ordinal))
            return (text, _) => text;
        var female = string.Equals(child.Sex, "F", StringComparison.OrdinalIgnoreCase);
        return (text, summary) =>
        {
            var t = text.Replace(scriptName, child.FirstName);
            if (summary && female)
            {
                t = t.Replace("s'est tu,", "s'est tue,")
                     .Replace(" il s'est apaisé", " elle s'est apaisée");
            }
            return t;
        };
    }

    private sealed class ScriptJson
    {
        public string ChildId { get; set; } = "J067";
        public int DurationSeconds { get; set; }
        public Dictionary<string, SeverityJson> Severity { get; set; } = new();
        public List<LineJson> Transcript { get; set; } = new();
        public string Summary { get; set; } = string.Empty;
        public DraftJson Draft { get; set; } = new();
        public string ConfidenceNote { get; set; } = string.Empty;
        /// <summary>First name used in the script's sentences.</summary>
        public string ChildFirstName { get; set; } = "Axel";
    }

    private sealed class SeverityJson
    {
        public string Severity { get; set; } = "benign";
        public string Reason { get; set; } = string.Empty;
    }

    private sealed class LineJson
    {
        public int AtSeconds { get; set; }
        public string Speaker { get; set; } = "adulte";
        public string Text { get; set; } = string.Empty;
    }

    private sealed class DraftJson
    {
        public string? TriggerCode { get; set; }
        public List<string> SignCodes { get; set; } = new();
        public List<string> StrategyCodes { get; set; } = new();
        public List<string> HelpedCodes { get; set; } = new();
        public string Outcome { get; set; } = "DESESCALADE_REUSSIE";
        public string TypeCode { get; set; } = "VIO_SYMBOLIQUE";
        public int Minutes { get; set; }
        public string PlaceLabel { get; set; } = string.Empty;
        public double? Lat { get; set; }
        public double? Lng { get; set; }
    }

    /// <summary>Seed/generated/crisis-script.json (spec G9), read once.</summary>
    private static readonly Lazy<ScriptJson> CrisisScript = new(() =>
        JsonSerializer.Deserialize<ScriptJson>(File.ReadAllText(SeedFiles.Generated("crisis-script.json")),
            new JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? new ScriptJson());
}
