using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>Mémoire: "Ce que Relais retient" (spec §3.4, §4.7). Owner: task B4.</summary>
[Route("api/children/{id}/memory")]
public class MemoryController : RelaisControllerBase
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;

    public MemoryController(CareBridgeDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    /// <summary>Notes, pinned first then newest first.</summary>
    [HttpGet]
    public ActionResult<List<MemoryNoteDto>> List(string id)
    {
        if (ForbidChild(id) is { } denied) return denied;
        return Ok(new List<MemoryNoteDto>()); // B4
    }

    [HttpPost]
    public ActionResult<MemoryNoteDto> Create(string id, [FromBody] MemoryNoteCreateDto request)
    {
        if (ForbidChild(id) is { } denied) return denied;
        return NotYet(); // B4
    }

    /// <summary>Pin / unpin or edit a note.</summary>
    [HttpPut("{noteId:int}")]
    public ActionResult<MemoryNoteDto> Update(string id, int noteId, [FromBody] MemoryNoteUpdateDto request)
    {
        if (ForbidChild(id) is { } denied) return denied;
        return NotYet(); // B4
    }

    [HttpDelete("{noteId:int}")]
    public IActionResult Delete(string id, int noteId)
    {
        if (ForbidChild(id) is { } denied) return denied;
        return NotYet(); // B4
    }
}
