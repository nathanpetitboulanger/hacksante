using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Controllers;

/// <summary>Mémoire: "Ce que Relais retient" (spec §3.4, §4.7). Owner: task B4.</summary>
/// <remarks>
/// Kinds: file (from the DITEP file, Excel), ai (Relais proposal accepted by a person), parent, team.
/// Notes of kind "file" can be pinned but not edited or deleted here: they belong to the DITEP file.
/// </remarks>
[Route("api/children/{id}/memory")]
public class MemoryController : RelaisControllerBase
{
    private static readonly string[] WritableKinds = { "ai", "parent", "team" };

    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;

    public MemoryController(CareBridgeDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    /// <summary>Notes, pinned first then newest first.</summary>
    [HttpGet]
    public async Task<ActionResult<List<MemoryNoteDto>>> List(string id, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var notes = await _db.MemoryNotes.AsNoTracking()
            .Where(n => n.ChildId == id)
            .OrderByDescending(n => n.Pinned).ThenByDescending(n => n.CreatedAt).ThenByDescending(n => n.Id)
            .ToListAsync(ct);
        return Ok(notes.Select(ToDto).ToList());
    }

    [HttpPost]
    public async Task<ActionResult<MemoryNoteDto>> Create(string id, [FromBody] MemoryNoteCreateDto request, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var text = (request?.Text ?? string.Empty).Trim();
        if (text.Length == 0) return Invalid("Écrivez ce que Relais doit retenir.");
        if (text.Length > 500) return Invalid("La note est un peu longue (500 caractères au plus).");

        var persona = Persona.Persona!;
        var kind = string.IsNullOrWhiteSpace(request!.Kind)
            ? (persona.Audience == Audiences.Parent ? "parent" : "team")
            : request.Kind.Trim().ToLowerInvariant();
        if (!WritableKinds.Contains(kind))
            return Invalid("Les notes du dossier viennent du DITEP : choisissez une note de la maison ou de l’équipe.");

        var note = new MemoryNote
        {
            ChildId = id,
            Text = text,
            Kind = kind,
            Source = kind == "ai"
                ? $"Relais (IA) · validé par {persona.FirstName}"
                : $"{persona.FirstName} ({LowerFirst(persona.RoleLabel)})",
            PersonaId = persona.PersonaId,
            Pinned = request.Pinned,
            CreatedAt = _clock.LiveNow,
        };
        _db.MemoryNotes.Add(note);
        await _db.SaveChangesAsync(ct);
        return Ok(ToDto(note));
    }

    /// <summary>Pin / unpin or edit a note.</summary>
    [HttpPut("{noteId:int}")]
    public async Task<ActionResult<MemoryNoteDto>> Update(string id, int noteId, [FromBody] MemoryNoteUpdateDto request, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var note = await _db.MemoryNotes.FirstOrDefaultAsync(n => n.Id == noteId && n.ChildId == id, ct);
        if (note is null) return NotFoundProblem("Note introuvable.");

        if (request?.Text is { } newText && newText.Trim() != note.Text)
        {
            if (note.Kind == "file") return ConflictProblem("Les notes du dossier ne se modifient pas ici : parlez-en au référent.");
            var text = newText.Trim();
            if (text.Length == 0) return Invalid("La note ne peut pas être vide.");
            if (text.Length > 500) return Invalid("La note est un peu longue (500 caractères au plus).");
            note.Text = text;
        }
        if (request?.Pinned is bool pinned) note.Pinned = pinned;
        await _db.SaveChangesAsync(ct);
        return Ok(ToDto(note));
    }

    [HttpDelete("{noteId:int}")]
    public async Task<IActionResult> Delete(string id, int noteId, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var note = await _db.MemoryNotes.FirstOrDefaultAsync(n => n.Id == noteId && n.ChildId == id, ct);
        if (note is null) return NotFoundProblem("Note introuvable.");
        if (note.Kind == "file") return ConflictProblem("Les notes du dossier ne se suppriment pas ici : parlez-en au référent.");
        _db.MemoryNotes.Remove(note);
        await _db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static MemoryNoteDto ToDto(MemoryNote n) => new()
    {
        Id = n.Id,
        Text = n.Text,
        Kind = n.Kind,
        Source = n.Source,
        CreatedOn = n.CreatedAt,
        Pinned = n.Pinned,
    };

    private static string LowerFirst(string s) => RelaisPhrases.LowerFirst(s);

    private ObjectResult Invalid(string detail) =>
        Problem(statusCode: StatusCodes.Status400BadRequest, title: "Note à revoir", detail: detail);

    private ObjectResult ConflictProblem(string detail) =>
        Problem(statusCode: StatusCodes.Status409Conflict, title: "Action impossible", detail: detail);
}
