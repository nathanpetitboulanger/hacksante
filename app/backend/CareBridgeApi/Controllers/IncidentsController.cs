using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using CareBridgeApi.DTOs;

namespace CareBridgeApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class IncidentsController : ControllerBase
{
    private readonly CareBridgeDbContext _db;
    public IncidentsController(CareBridgeDbContext db) => _db = db;

    // GET: api/Incidents?childId=CHILD-001
    [HttpGet]
    public async Task<ActionResult<IEnumerable<IncidentDto>>> GetAll([FromQuery] string? childId, [FromQuery] string? severity)
    {
        var q = _db.Incidents
            .Include(i => i.IncidentBehaviours).ThenInclude(ib => ib.BehaviourType)
            .Include(i => i.IncidentTriggers)
            .Include(i => i.IncidentInterventions).ThenInclude(ii => ii.Intervention)
            .Include(i => i.IncidentInterventions).ThenInclude(ii => ii.Outcome)
            .AsNoTracking();

        if (!string.IsNullOrEmpty(childId)) q = q.Where(i => i.ChildId == childId);
        if (!string.IsNullOrEmpty(severity) && severity != "ALL")
            q = q.Where(i => i.Severity == severity);

        var list = await q.OrderByDescending(i => i.IncidentDate).ToListAsync();
        var dtos = list.Select(ToDto).ToList();
        return Ok(dtos);
    }

    // GET: api/Incidents/{id}
    [HttpGet("{id:int}")]
    public async Task<ActionResult<IncidentDto>> Get(int id)
    {
        var i = await _db.Incidents
            .Include(x => x.IncidentBehaviours).ThenInclude(ib => ib.BehaviourType)
            .Include(x => x.IncidentTriggers)
            .Include(x => x.IncidentInterventions).ThenInclude(ii => ii.Intervention)
            .Include(x => x.IncidentInterventions).ThenInclude(ii => ii.Outcome)
            .FirstOrDefaultAsync(x => x.IncidentId == id);
        if (i == null) return NotFound();
        return Ok(ToDto(i));
    }

    // POST: api/Incidents
    [HttpPost]
    public async Task<ActionResult<IncidentDto>> Create([FromBody] IncidentCreateDto dto)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var child = await _db.ChildProfiles.FindAsync(dto.ChildId);
        if (child == null) return NotFound($"Child {dto.ChildId} not found.");

        var code = string.IsNullOrWhiteSpace(dto.IncidentCode)
            ? $"INC-{DateTime.UtcNow:yyyyMMddHHmmss}"
            : dto.IncidentCode;

        var entity = new Incident
        {
            IncidentCode = code,
            ChildId = dto.ChildId,
            IncidentDate = dto.IncidentDate == default ? DateTime.UtcNow : dto.IncidentDate,
            Context = dto.Context,
            DurationMinutes = dto.DurationMinutes,
            Severity = dto.Severity,
            Description = dto.Description,
            RecordedByRole = "API"
        };
        _db.Incidents.Add(entity);
        await _db.SaveChangesAsync();

        // Link behaviours by name (create if missing)
        foreach (var bName in dto.BehaviourNames.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            var bt = await _db.BehaviourTypes.FirstOrDefaultAsync(b => b.BehaviourName == bName);
            if (bt == null)
            {
                bt = new BehaviourType { BehaviourName = bName, Category = "General", BaseSafetyWeight = 1 };
                _db.BehaviourTypes.Add(bt);
                await _db.SaveChangesAsync();
            }
            _db.IncidentBehaviours.Add(new IncidentBehaviour { IncidentId = entity.IncidentId, BehaviourTypeId = bt.BehaviourTypeId });
        }

        // Trigger
        if (!string.IsNullOrWhiteSpace(dto.Trigger))
        {
            _db.IncidentTriggers.Add(new IncidentTrigger
            {
                IncidentId = entity.IncidentId,
                TriggerName = dto.Trigger,
                IsConfirmed = dto.TriggerConfirmed,
                ConfidenceLevel = dto.TriggerConfirmed ? "Confirmed" : "Suspected"
            });
        }

        // Intervention + outcome
        var interventionId = dto.InterventionId ?? await ResolveInterventionId(dto.InterventionName);
        var outcomeId = dto.OutcomeId ?? await ResolveOutcomeId(dto.OutcomeName);
        if (interventionId.HasValue && outcomeId.HasValue)
        {
            _db.IncidentInterventions.Add(new IncidentIntervention
            {
                IncidentId = entity.IncidentId,
                InterventionId = interventionId.Value,
                OutcomeId = outcomeId.Value,
                WasSustained = true
            });
        }

        await _db.SaveChangesAsync();

        var created = await _db.Incidents
            .Include(i => i.IncidentBehaviours).ThenInclude(ib => ib.BehaviourType)
            .Include(i => i.IncidentTriggers)
            .Include(i => i.IncidentInterventions).ThenInclude(ii => ii.Intervention)
            .Include(i => i.IncidentInterventions).ThenInclude(ii => ii.Outcome)
            .FirstAsync(i => i.IncidentId == entity.IncidentId);

        return CreatedAtAction(nameof(Get), new { id = entity.IncidentId }, ToDto(created));
    }

    // PUT: api/Incidents/{id}
    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] IncidentCreateDto dto)
    {
        var entity = await _db.Incidents
            .Include(i => i.IncidentBehaviours)
            .Include(i => i.IncidentTriggers)
            .Include(i => i.IncidentInterventions)
            .FirstOrDefaultAsync(i => i.IncidentId == id);
        if (entity == null) return NotFound();

        entity.IncidentDate = dto.IncidentDate == default ? entity.IncidentDate : dto.IncidentDate;
        entity.Context = dto.Context;
        entity.DurationMinutes = dto.DurationMinutes;
        entity.Severity = dto.Severity;
        entity.Description = dto.Description;

        // Replace behaviours
        _db.IncidentBehaviours.RemoveRange(entity.IncidentBehaviours);
        foreach (var bName in dto.BehaviourNames.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            var bt = await _db.BehaviourTypes.FirstOrDefaultAsync(b => b.BehaviourName == bName);
            if (bt == null)
            {
                bt = new BehaviourType { BehaviourName = bName, Category = "General", BaseSafetyWeight = 1 };
                _db.BehaviourTypes.Add(bt);
                await _db.SaveChangesAsync();
            }
            _db.IncidentBehaviours.Add(new IncidentBehaviour { IncidentId = entity.IncidentId, BehaviourTypeId = bt.BehaviourTypeId });
        }

        // Replace trigger
        _db.IncidentTriggers.RemoveRange(entity.IncidentTriggers);
        if (!string.IsNullOrWhiteSpace(dto.Trigger))
        {
            _db.IncidentTriggers.Add(new IncidentTrigger
            {
                IncidentId = entity.IncidentId,
                TriggerName = dto.Trigger,
                IsConfirmed = dto.TriggerConfirmed,
                ConfidenceLevel = dto.TriggerConfirmed ? "Confirmed" : "Suspected"
            });
        }

        // Replace intervention
        _db.IncidentInterventions.RemoveRange(entity.IncidentInterventions);
        var interventionId = dto.InterventionId ?? await ResolveInterventionId(dto.InterventionName);
        var outcomeId = dto.OutcomeId ?? await ResolveOutcomeId(dto.OutcomeName);
        if (interventionId.HasValue && outcomeId.HasValue)
        {
            _db.IncidentInterventions.Add(new IncidentIntervention
            {
                IncidentId = entity.IncidentId,
                InterventionId = interventionId.Value,
                OutcomeId = outcomeId.Value,
                WasSustained = true
            });
        }

        await _db.SaveChangesAsync();
        return NoContent();
    }

    // DELETE: api/Incidents/{id}
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var entity = await _db.Incidents.FindAsync(id);
        if (entity == null) return NotFound();
        _db.Incidents.Remove(entity);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ---- helpers ----
    private async Task<int?> ResolveInterventionId(string? name)
    {
        if (string.IsNullOrWhiteSpace(name)) return null;
        var iv = await _db.Interventions.FirstOrDefaultAsync(x => x.InterventionName == name);
        if (iv == null)
        {
            iv = new Intervention { InterventionName = name, Category = "General" };
            _db.Interventions.Add(iv);
            await _db.SaveChangesAsync();
        }
        return iv.InterventionId;
    }

    private async Task<int?> ResolveOutcomeId(string? name)
    {
        if (string.IsNullOrWhiteSpace(name)) return null;
        var o = await _db.InterventionOutcomes.FirstOrDefaultAsync(x => x.OutcomeName == name);
        if (o == null)
        {
            var score = name switch
            {
                "Successful" => 1.00m,
                "Partially Successful" => 0.50m,
                "Ineffective" => 0.00m,
                "Adverse" => -1.00m,
                _ => 0.00m
            };
            o = new InterventionOutcome { OutcomeName = name, EffectivenessScore = score };
            _db.InterventionOutcomes.Add(o);
            await _db.SaveChangesAsync();
        }
        return o.OutcomeId;
    }

    internal static IncidentDto ToDto(Incident i) => new()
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
        Behaviours = i.IncidentBehaviours.Select(ib => ib.BehaviourType?.BehaviourName ?? "").Where(s => !string.IsNullOrEmpty(s)).ToList(),
        PrimaryTrigger = i.IncidentTriggers.FirstOrDefault()?.TriggerName,
        TriggerConfirmed = i.IncidentTriggers.FirstOrDefault()?.IsConfirmed ?? false,
        Interventions = i.IncidentInterventions.Select(ii => new InterventionAttemptDto
        {
            IncidentInterventionId = ii.IncidentInterventionId,
            InterventionId = ii.InterventionId,
            InterventionName = ii.Intervention?.InterventionName ?? "",
            OutcomeId = ii.OutcomeId,
            OutcomeName = ii.Outcome?.OutcomeName ?? "",
            WasSustained = ii.WasSustained
        }).ToList()
    };
}
