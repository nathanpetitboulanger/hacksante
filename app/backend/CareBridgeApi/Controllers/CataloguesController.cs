using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CareBridgeApi.Data;
using CareBridgeApi.DTOs;

namespace CareBridgeApi.Controllers;

/// <summary>
/// Read-only catalogue endpoints for BehaviourTypes, Interventions, InterventionOutcomes.
/// </summary>
[ApiController]
[Route("api/[controller]")]
public class CataloguesController : ControllerBase
{
    private readonly CareBridgeDbContext _db;
    public CataloguesController(CareBridgeDbContext db) => _db = db;

    // GET: api/Catalogues/behaviour-types
    [HttpGet("behaviour-types")]
    public async Task<ActionResult<IEnumerable<BehaviourTypeDto>>> BehaviourTypes()
    {
        var list = await _db.BehaviourTypes
            .AsNoTracking()
            .OrderBy(b => b.BehaviourName)
            .Select(b => new BehaviourTypeDto
            {
                BehaviourTypeId = b.BehaviourTypeId,
                BehaviourName = b.BehaviourName,
                Category = b.Category,
                BaseSafetyWeight = b.BaseSafetyWeight,
                Description = b.Description
            })
            .ToListAsync();
        return Ok(list);
    }

    // GET: api/Catalogues/interventions
    [HttpGet("interventions")]
    public async Task<ActionResult<IEnumerable<InterventionDto>>> Interventions()
    {
        var list = await _db.Interventions
            .AsNoTracking()
            .OrderBy(i => i.InterventionName)
            .Select(i => new InterventionDto
            {
                InterventionId = i.InterventionId,
                InterventionName = i.InterventionName,
                Category = i.Category,
                Description = i.Description
            })
            .ToListAsync();
        return Ok(list);
    }

    // GET: api/Catalogues/outcomes
    [HttpGet("outcomes")]
    public async Task<ActionResult<IEnumerable<OutcomeDto>>> Outcomes()
    {
        var list = await _db.InterventionOutcomes
            .AsNoTracking()
            .OrderBy(o => o.OutcomeId)
            .Select(o => new OutcomeDto
            {
                OutcomeId = o.OutcomeId,
                OutcomeName = o.OutcomeName,
                EffectivenessScore = o.EffectivenessScore
            })
            .ToListAsync();
        return Ok(list);
    }
}
