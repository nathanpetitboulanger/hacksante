using System.Text.Json;
using CareBridgeApi.Contracts;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>« Je veux de l’aide »: demande aux proches qui voient l’enfant.</summary>
[Route("api")]
public class HelpController : RelaisControllerBase
{
    private readonly IHelpRequestService _help;
    private readonly IHelpAssistant _assistant;

    public HelpController(IHelpRequestService help, IHelpAssistant assistant)
    {
        _help = help;
        _assistant = assistant;
    }

    [HttpPost("children/{id}/help-requests")]
    public async Task<ActionResult<HelpRequestCreatedDto>> Create(string id, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        return Ok(await _help.CreateAsync(id, ct));
    }

    /// <summary>
    /// Écran « Aujourd’hui » ouvert: prépare le modèle au prompt d’aide en arrière-plan (202), pour que la
    /// première phrase de l’adulte reçoive une réponse rapide. Ne crée aucune demande, ne prévient personne.
    /// </summary>
    [HttpPost("children/{id}/help-requests/prime")]
    public async Task<IActionResult> Prime(string id, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        await _assistant.PrimeAsync(id, ct);
        return Accepted();
    }

    [HttpGet("help-requests/incoming")]
    public async Task<ActionResult<List<IncomingHelpDto>>> Incoming(CancellationToken ct) =>
        Ok(await _help.IncomingAsync(ct));

    [HttpGet("help-requests/{id:int}")]
    public async Task<ActionResult<HelpRequestDto>> Get(int id, CancellationToken ct)
    {
        var request = await _help.FindAsync(id, ct);
        if (request is null) return NotFoundProblem("Demande d’aide introuvable.");
        if (request.PersonaId != Persona.PersonaId && !_help.IsRecipient(request)) return Forbidden();
        return Ok(IHelpRequestService.ToDto(request));
    }

    [HttpPost("help-requests/{id:int}/seen")]
    public async Task<ActionResult<HelpRequestDto>> Seen(int id, CancellationToken ct)
    {
        var request = await _help.FindAsync(id, ct);
        if (request is null) return NotFoundProblem("Demande d’aide introuvable.");
        if (!_help.IsRecipient(request)) return Forbidden();
        return await Run(async () => Ok(await _help.MarkSeenAsync(request, ct)));
    }

    [HttpPost("help-requests/{id:int}/close")]
    public async Task<ActionResult<HelpRequestDto>> Close(int id, CancellationToken ct)
    {
        var request = await _help.FindAsync(id, ct);
        if (request is null) return NotFoundProblem("Demande d’aide introuvable.");
        if (request.PersonaId != Persona.PersonaId) return Forbidden();
        return await Run(async () => Ok(await _help.CloseAsync(request, ct)));
    }

    /// <summary>Conversation avec l’assistant (demandeur seulement). Rien n’est stocké ni journalisé.</summary>
    [HttpPost("help-requests/{id:int}/messages")]
    public async Task<ActionResult<AssistantReplyDto>> Messages(int id, [FromBody] HelpMessagesRequest body, CancellationToken ct)
    {
        var request = await _help.FindAsync(id, ct);
        if (request is null) return NotFoundProblem("Demande d’aide introuvable.");
        if (request.PersonaId != Persona.PersonaId) return Forbidden();
        if (request.Status == "closed")
            return Problem(statusCode: StatusCodes.Status409Conflict, title: "Action impossible maintenant",
                detail: "Cette demande d’aide est déjà fermée.");

        if (body.ToTurns() is not { } turns)
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Conversation invalide",
                detail: HelpMessagesRequest.InvalidDetail);
        return Ok(await _assistant.ReplyAsync(request.ChildId, turns, ct));
    }

    /// <summary>
    /// La même conversation, réponse en flux NDJSON (une phrase par ligne: <c>{ text, mode, replace }</c>) pour
    /// que la page la lise à voix haute dès la première phrase. Rien n’est stocké ni journalisé.
    /// </summary>
    [HttpPost("help-requests/{id:int}/messages/stream")]
    public async Task<IActionResult> MessagesStream(int id, [FromBody] HelpMessagesRequest body, CancellationToken ct)
    {
        var request = await _help.FindAsync(id, ct);
        if (request is null) return NotFoundProblem("Demande d’aide introuvable.");
        if (request.PersonaId != Persona.PersonaId) return Forbidden();
        if (request.Status == "closed")
            return Problem(statusCode: StatusCodes.Status409Conflict, title: "Action impossible maintenant",
                detail: "Cette demande d’aide est déjà fermée.");
        if (body.ToTurns() is not { } turns)
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Conversation invalide",
                detail: HelpMessagesRequest.InvalidDetail);

        Response.ContentType = "application/x-ndjson; charset=utf-8";
        Response.Headers.CacheControl = "no-store";
        await foreach (var e in _assistant.StreamAsync(request.ChildId, turns, ct))
        {
            await Response.WriteAsync(JsonSerializer.Serialize(e, JsonOptions) + "\n", ct);
            await Response.Body.FlushAsync(ct);
        }
        return new EmptyResult();
    }

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private ObjectResult Forbidden() =>
        Problem(statusCode: StatusCodes.Status403Forbidden, title: "Accès refusé", detail: "Cette demande d’aide ne vous concerne pas.");

    private async Task<ActionResult> Run(Func<Task<ActionResult>> action)
    {
        try { return await action(); }
        catch (HelpRequestException e)
        {
            return Problem(statusCode: StatusCodes.Status409Conflict, title: "Action impossible maintenant", detail: e.Message);
        }
    }
}
