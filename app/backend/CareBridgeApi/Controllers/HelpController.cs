using CareBridgeApi.Contracts;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>« Je veux de l’aide »: demande aux proches qui voient l’enfant.</summary>
[Route("api")]
public class HelpController : RelaisControllerBase
{
    private const int MaxTurns = 30;
    private const int MaxTurnLength = 1000;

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

        var messages = body.Messages ?? new List<HelpMessageDto>();
        var valid = messages.Count is > 0 and <= MaxTurns
                    && messages.All(m => m.Role is "user" or "assistant" && m.Text is { Length: <= MaxTurnLength })
                    && messages[^1].Role == "user" && !string.IsNullOrWhiteSpace(messages[^1].Text);
        if (!valid)
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Conversation invalide",
                detail: $"Jusqu’à {MaxTurns} messages de {MaxTurnLength} caractères au plus ; le dernier vient de vous.");

        var turns = messages.Select(m => new ChatTurn(m.Role, m.Text)).ToList();
        return Ok(await _assistant.ReplyAsync(request.ChildId, turns, ct));
    }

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
