using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using CareBridgeApi.DTOs;

namespace CareBridgeApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ObservationsController : ControllerBase
{
    private readonly CareBridgeDbContext _db;
    public ObservationsController(CareBridgeDbContext db) => _db = db;

    // GET: api/Observations?childId=CHILD-001
    [HttpGet]
    public async Task<ActionResult<IEnumerable<ObservationDto>>> GetAll([FromQuery] string? childId)
    {
        var q = _db.CurrentObservations.AsNoTracking();
        if (!string.IsNullOrEmpty(childId)) q = q.Where(o => o.ChildId == childId);
        var list = await q.OrderByDescending(o => o.RecordedAt).ToListAsync();
        return Ok(list.Select(ToDto));
    }

    // GET: api/Observations/{id}
    [HttpGet("{id:int}")]
    public async Task<ActionResult<ObservationDto>> Get(int id)
    {
        var o = await _db.CurrentObservations.FindAsync(id);
        if (o == null) return NotFound();
        return Ok(ToDto(o));
    }

    // POST: api/Observations
    [HttpPost]
    public async Task<ActionResult<ObservationDto>> Create([FromBody] ObservationCreateDto dto)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var child = await _db.ChildProfiles.FindAsync(dto.ChildId);
        if (child == null) return NotFound($"Child {dto.ChildId} not found.");

        var entity = new CurrentObservation
        {
            ChildId = dto.ChildId,
            ObservedState = dto.ObservedState,
            EnvironmentContext = dto.EnvironmentContext,
            IsImmediateDanger = dto.IsImmediateDanger,
            RecommendedGuidance = dto.RecommendedGuidance,
            RecordedAt = DateTime.UtcNow
        };
        _db.CurrentObservations.Add(entity);
        await _db.SaveChangesAsync();
        return CreatedAtAction(nameof(Get), new { id = entity.ObservationId }, ToDto(entity));
    }

    // DELETE: api/Observations/{id}
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var entity = await _db.CurrentObservations.FindAsync(id);
        if (entity == null) return NotFound();
        _db.CurrentObservations.Remove(entity);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    internal static ObservationDto ToDto(CurrentObservation o) => new()
    {
        ObservationId = o.ObservationId,
        ChildId = o.ChildId,
        ObservedState = o.ObservedState,
        EnvironmentContext = o.EnvironmentContext,
        IsImmediateDanger = o.IsImmediateDanger,
        RecommendedGuidance = o.RecommendedGuidance,
        RecordedAt = o.RecordedAt,
        RecordedAtDisplay = o.RecordedAt.ToString("HH:mm")
    };
}
