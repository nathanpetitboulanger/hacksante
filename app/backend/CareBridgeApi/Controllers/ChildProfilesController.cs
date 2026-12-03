using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using CareBridgeApi.DTOs;

namespace CareBridgeApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ChildProfilesController : ControllerBase
{
    private readonly CareBridgeDbContext _db;
    public ChildProfilesController(CareBridgeDbContext db) => _db = db;

    // GET: api/ChildProfiles
    [HttpGet]
    public async Task<ActionResult<IEnumerable<ChildProfileDto>>> GetAll()
    {
        var list = await _db.ChildProfiles
            .AsNoTracking()
            .OrderBy(c => c.ChildId)
            .Select(c => ToDto(c))
            .ToListAsync();
        return Ok(list);
    }

    // GET: api/ChildProfiles/{childId}
    [HttpGet("{childId}")]
    public async Task<ActionResult<ChildProfileDto>> Get(string childId)
    {
        var c = await _db.ChildProfiles.FindAsync(childId);
        if (c == null) return NotFound();
        return Ok(ToDto(c));
    }

    // GET: api/ChildProfiles/{childId}/detail  (full aggregate view)
    [HttpGet("{childId}/detail")]
    public async Task<ActionResult<ChildProfileDetailDto>> GetDetail(string childId)
    {
        var child = await _db.ChildProfiles.FindAsync(childId);
        if (child == null) return NotFound();

        var incidents = await _db.Incidents
            .Where(i => i.ChildId == childId)
            .OrderByDescending(i => i.IncidentDate)
            .Select(i => new IncidentDto
            {
                IncidentId = i.IncidentId,
                IncidentCode = i.IncidentCode,
                ChildId = i.ChildId,
                IncidentDate = i.IncidentDate,
                DisplayDate = i.IncidentDate.ToString("dd/MM/yyyy"),
                Context = i.Context,
                DurationMinutes = i.DurationMinutes,
                Severity = i.Severity,
                Description = i.Description,
                Behaviours = i.IncidentBehaviours.Select(ib => ib.BehaviourType!.BehaviourName).ToList(),
                PrimaryTrigger = i.IncidentTriggers.FirstOrDefault() != null ? i.IncidentTriggers.First().TriggerName : null,
                TriggerConfirmed = i.IncidentTriggers.FirstOrDefault() != null && i.IncidentTriggers.First().IsConfirmed,
                Interventions = i.IncidentInterventions.Select(ii => new InterventionAttemptDto
                {
                    IncidentInterventionId = ii.IncidentInterventionId,
                    InterventionId = ii.InterventionId,
                    InterventionName = ii.Intervention!.InterventionName,
                    OutcomeId = ii.OutcomeId,
                    OutcomeName = ii.Outcome!.OutcomeName,
                    WasSustained = ii.WasSustained
                }).ToList()
            })
            .ToListAsync();

        var instructions = await _db.ChildSupportInstructions
            .Where(s => s.ChildId == childId)
            .OrderByDescending(s => s.Priority == "Critical")
            .ThenByDescending(s => s.Priority == "High")
            .Select(s => new SupportInstructionDto
            {
                InstructionId = s.InstructionId,
                ChildId = s.ChildId,
                InstructionType = s.InstructionType,
                InstructionText = s.InstructionText,
                Priority = s.Priority,
                Source = s.Source,
                ValidatedBy = s.ValidatedBy,
                LastReviewedAt = s.LastReviewedAt,
                LastReviewedDisplay = s.LastReviewedAt.HasValue ? s.LastReviewedAt.Value.ToString("dd/MM/yyyy") : ""
            })
            .ToListAsync();

        var observations = await _db.CurrentObservations
            .Where(o => o.ChildId == childId)
            .OrderByDescending(o => o.RecordedAt)
            .Select(o => new ObservationDto
            {
                ObservationId = o.ObservationId,
                ChildId = o.ChildId,
                ObservedState = o.ObservedState,
                EnvironmentContext = o.EnvironmentContext,
                IsImmediateDanger = o.IsImmediateDanger,
                RecommendedGuidance = o.RecommendedGuidance,
                RecordedAt = o.RecordedAt,
                RecordedAtDisplay = o.RecordedAt.ToString("HH:mm")
            })
            .ToListAsync();

        var rankedBehaviours = AnalyticsController.ComputeRankedBehaviours(incidents);
        var rankedInterventions = AnalyticsController.ComputeRankedInterventions(incidents);

        var detail = new ChildProfileDetailDto
        {
            ChildId = child.ChildId,
            FirstName = child.FirstName,
            LastName = child.LastName,
            DateOfBirth = child.DateOfBirth,
            PhotoUrl = child.PhotoUrl,
            CommunicationType = child.CommunicationType,
            DevelopmentalNotes = child.DevelopmentalNotes,
            KnownConditions = child.KnownConditions,
            KnownTriggersSummary = child.KnownTriggersSummary,
            EmergencyContactRef = child.EmergencyContactRef,
            CarePlanReference = child.CarePlanReference,
            IsActive = child.IsActive,
            CreatedAt = child.CreatedAt,
            UpdatedAt = child.UpdatedAt,
            Incidents = incidents,
            Instructions = instructions,
            Observations = observations,
            RankedBehaviours = rankedBehaviours,
            RankedInterventions = rankedInterventions
        };
        return Ok(detail);
    }

    // POST: api/ChildProfiles
    [HttpPost]
    public async Task<ActionResult<ChildProfileDto>> Create([FromBody] ChildProfileCreateDto dto)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        var childId = string.IsNullOrWhiteSpace(dto.ChildId)
            ? $"CHILD-{Guid.NewGuid().ToString("N").Substring(0, 6).ToUpper()}"
            : dto.ChildId;

        if (await _db.ChildProfiles.AnyAsync(c => c.ChildId == childId))
            return Conflict($"Child with id {childId} already exists.");

        var entity = new ChildProfile
        {
            ChildId = childId,
            FirstName = dto.FirstName,
            LastName = dto.LastName,
            DateOfBirth = dto.DateOfBirth,
            PhotoUrl = dto.PhotoUrl,
            CommunicationType = dto.CommunicationType,
            DevelopmentalNotes = dto.DevelopmentalNotes,
            KnownConditions = dto.KnownConditions,
            KnownTriggersSummary = dto.KnownTriggersSummary,
            EmergencyContactRef = dto.EmergencyContactRef,
            CarePlanReference = dto.CarePlanReference,
            IsActive = dto.IsActive,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        _db.ChildProfiles.Add(entity);
        await _db.SaveChangesAsync();

        // Seed two default instructions so new profile is usable immediately
        _db.ChildSupportInstructions.AddRange(
            new ChildSupportInstruction { ChildId = childId, InstructionType = "DO", InstructionText = "Speak calmly and give one clear instruction at a time.", Priority = "High", Source = "Clinical Care Plan", ValidatedBy = "Care Coordinator", LastReviewedAt = DateTime.UtcNow.Date },
            new ChildSupportInstruction { ChildId = childId, InstructionType = "DONT", InstructionText = "Don't raise your voice or make sudden physical contact.", Priority = "Critical", Source = "Clinical Care Plan", ValidatedBy = "Safeguarding Lead", LastReviewedAt = DateTime.UtcNow.Date }
        );
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(Get), new { childId = entity.ChildId }, ToDto(entity));
    }

    // PUT: api/ChildProfiles/{childId}
    [HttpPut("{childId}")]
    public async Task<IActionResult> Update(string childId, [FromBody] ChildProfileCreateDto dto)
    {
        var entity = await _db.ChildProfiles.FindAsync(childId);
        if (entity == null) return NotFound();

        entity.FirstName = dto.FirstName;
        entity.LastName = dto.LastName;
        entity.DateOfBirth = dto.DateOfBirth;
        entity.PhotoUrl = dto.PhotoUrl;
        entity.CommunicationType = dto.CommunicationType;
        entity.DevelopmentalNotes = dto.DevelopmentalNotes;
        entity.KnownConditions = dto.KnownConditions;
        entity.KnownTriggersSummary = dto.KnownTriggersSummary;
        entity.EmergencyContactRef = dto.EmergencyContactRef;
        entity.CarePlanReference = dto.CarePlanReference;
        entity.IsActive = dto.IsActive;
        entity.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return NoContent();
    }

    // DELETE: api/ChildProfiles/{childId}
    [HttpDelete("{childId}")]
    public async Task<IActionResult> Delete(string childId)
    {
        var entity = await _db.ChildProfiles.FindAsync(childId);
        if (entity == null) return NotFound();
        _db.ChildProfiles.Remove(entity);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    internal static ChildProfileDto ToDto(ChildProfile c) => new()
    {
        ChildId = c.ChildId,
        FirstName = c.FirstName,
        LastName = c.LastName,
        DateOfBirth = c.DateOfBirth,
        PhotoUrl = c.PhotoUrl,
        CommunicationType = c.CommunicationType,
        DevelopmentalNotes = c.DevelopmentalNotes,
        KnownConditions = c.KnownConditions,
        KnownTriggersSummary = c.KnownTriggersSummary,
        EmergencyContactRef = c.EmergencyContactRef,
        CarePlanReference = c.CarePlanReference,
        IsActive = c.IsActive,
        CreatedAt = c.CreatedAt,
        UpdatedAt = c.UpdatedAt
    };
}
