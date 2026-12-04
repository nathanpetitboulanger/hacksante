using CareBridgeApi.Contracts;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>« Je veux de l’aide »: demande aux proches qui voient l’enfant.</summary>
[Route("api")]
public class HelpController : RelaisControllerBase
{
    private readonly IHelpRequestService _help;

    public HelpController(IHelpRequestService help) => _help = help;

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
