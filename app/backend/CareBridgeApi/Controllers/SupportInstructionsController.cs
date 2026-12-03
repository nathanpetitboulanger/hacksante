using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using CareBridgeApi.DTOs;

namespace CareBridgeApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class SupportInstructionsController : ControllerBase
{
    private readonly CareBridgeDbContext _db;
    public SupportInstructionsController(CareBridgeDbContext db) => _db = db;

    // GET: api/SupportInstructions?childId=CHILD-001&type=DO
    [HttpGet]
    public async Task<ActionResult<IEnumerable<SupportInstructionDto>>> GetAll([FromQuery] string? childId, [FromQuery] string? type)
    {
        var q = _db.ChildSupportInstructions.AsNoTracking();
        if (!string.IsNullOrEmpty(childId)) q = q.Where(s => s.ChildId == childId);
        if (!string.IsNullOrEmpty(type) && (type == "DO" || type == "DONT"))
            q = q.Where(s => s.InstructionType == type);

        var list = await q
            .OrderByDescending(s => s.Priority == "Critical")
            .ThenByDescending(s => s.Priority == "High")
            .ThenBy(s => s.InstructionId)
            .ToListAsync();

        return Ok(list.Select(ToDto));
    }

    // GET: api/SupportInstructions/{id}
    [HttpGet("{id:int}")]
    public async Task<ActionResult<SupportInstructionDto>> Get(int id)
    {
        var s = await _db.ChildSupportInstructions.FindAsync(id);
        if (s == null) return NotFound();
        return Ok(ToDto(s));
    }

    // POST: api/SupportInstructions
    [HttpPost]
    public async Task<ActionResult<SupportInstructionDto>> Create([FromBody] SupportInstructionCreateDto dto)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        var child = await _db.ChildProfiles.FindAsync(dto.ChildId);
        if (child == null) return NotFound($"Child {dto.ChildId} not found.");

        var entity = new ChildSupportInstruction
        {
            ChildId = dto.ChildId,
            InstructionType = dto.InstructionType == "DONT" ? "DONT" : "DO",
            InstructionText = dto.InstructionText,
            Priority = dto.Priority,
            Source = dto.Source,
            ValidatedBy = dto.ValidatedBy,
            LastReviewedAt = dto.LastReviewedAt ?? DateTime.UtcNow.Date,
            IsActive = true
        };
        _db.ChildSupportInstructions.Add(entity);
        await _db.SaveChangesAsync();
        return CreatedAtAction(nameof(Get), new { id = entity.InstructionId }, ToDto(entity));
    }

    // PUT: api/SupportInstructions/{id}
    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] SupportInstructionCreateDto dto)
    {
        var entity = await _db.ChildSupportInstructions.FindAsync(id);
        if (entity == null) return NotFound();
        entity.InstructionType = dto.InstructionType == "DONT" ? "DONT" : "DO";
        entity.InstructionText = dto.InstructionText;
        entity.Priority = dto.Priority;
        entity.Source = dto.Source;
        entity.ValidatedBy = dto.ValidatedBy;
        entity.LastReviewedAt = dto.LastReviewedAt ?? DateTime.UtcNow.Date;
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // DELETE: api/SupportInstructions/{id}
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var entity = await _db.ChildSupportInstructions.FindAsync(id);
        if (entity == null) return NotFound();
        _db.ChildSupportInstructions.Remove(entity);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    internal static SupportInstructionDto ToDto(ChildSupportInstruction s) => new()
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
    };
}
