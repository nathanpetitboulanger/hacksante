using CareBridgeApi.Contracts;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>Veille: mocked crisis sessions and the child's circle (spec §3.4, §4.4). Owner: task B4.</summary>
/// <remarks>
/// State machine: recording → acknowledged ("Je gère") | calling (no feedback) → ended → saved (journal).
/// Refused transitions answer 409 with a French ProblemDetails; repeated calls are idempotent where it is harmless
/// (ack twice, end twice, journal twice returns the saved episode).
/// </remarks>
[Route("api")]
public class CrisisController : RelaisControllerBase
{
    private readonly ICrisisService _crisis;

    public CrisisController(ICrisisService crisis) => _crisis = crisis;

    /// <summary>Starts a (simulated) crisis session: recording, circle notified, ack countdown.</summary>
    [HttpPost("children/{id}/crisis-sessions")]
    public async Task<ActionResult<CrisisSessionDto>> Start(string id, [FromBody] CrisisSessionCreateDto request, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        return await Run(async () => Ok(await _crisis.StartAsync(id, request ?? new CrisisSessionCreateDto(), ct)));
    }

    /// <summary>"Je gère".</summary>
    [HttpPost("crisis-sessions/{sessionId:int}/ack")]
    public async Task<ActionResult<CrisisAckDto>> Ack(int sessionId, CancellationToken ct)
    {
        if (await GuardSession(sessionId, ct) is { } denied) return denied;
        return await Run(async () =>
        {
            var dto = await _crisis.AcknowledgeAsync(sessionId, ct);
            return dto is null ? NotFoundProblem("Session introuvable.") : Ok(dto);
        });
    }

    /// <summary>No feedback after the delay: the app rings the first circle contact (mock).</summary>
    [HttpPost("crisis-sessions/{sessionId:int}/escalate")]
    public async Task<ActionResult<CrisisEscalationDto>> Escalate(int sessionId, CancellationToken ct)
    {
        if (await GuardSession(sessionId, ct) is { } denied) return denied;
        return await Run(async () =>
        {
            var dto = await _crisis.EscalateAsync(sessionId, ct);
            return dto is null ? NotFoundProblem("Session introuvable.") : Ok(dto);
        });
    }

    /// <summary>"C'est redescendu": mock transcript, summary and journal draft.</summary>
    [HttpPost("crisis-sessions/{sessionId:int}/end")]
    public async Task<ActionResult<CrisisAnalysisDto>> End(int sessionId, CancellationToken ct)
    {
        if (await GuardSession(sessionId, ct) is { } denied) return denied;
        return await Run(async () =>
        {
            var dto = await _crisis.EndAsync(sessionId, ct);
            return dto is null ? NotFoundProblem("Session introuvable.") : Ok(dto);
        });
    }

    /// <summary>Human-validated draft → episode (Incident, Source = APP).</summary>
    [HttpPost("crisis-sessions/{sessionId:int}/journal")]
    public async Task<ActionResult<EpisodeDto>> Journal(int sessionId, [FromBody] EpisodeDraftDto draft, CancellationToken ct)
    {
        if (await GuardSession(sessionId, ct) is { } denied) return denied;
        return await Run(async () =>
        {
            var dto = await _crisis.SaveJournalAsync(sessionId, draft, ct);
            return dto is null ? NotFoundProblem("Session introuvable.") : Ok(dto);
        });
    }

    [HttpGet("children/{id}/circle")]
    public async Task<ActionResult<List<ContactDto>>> GetCircle(string id, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        return Ok(await _crisis.GetCircleAsync(id, ct));
    }

    [HttpPut("children/{id}/circle")]
    public async Task<ActionResult<List<ContactDto>>> PutCircle(string id, [FromBody] List<ContactDto> contacts, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        return await Run(async () => Ok(await _crisis.SaveCircleAsync(id, contacts, ct)));
    }

    private async Task<ActionResult?> GuardSession(int sessionId, CancellationToken ct)
    {
        var childId = await _crisis.GetSessionChildIdAsync(sessionId, ct);
        if (childId is null) return NotFoundProblem("Session introuvable.");
        return ForbidChild(childId);
    }

    private async Task<ActionResult> Run(Func<Task<ActionResult>> action)
    {
        try
        {
            return await action();
        }
        catch (CrisisRequestException e)
        {
            return Problem(statusCode: e.Status,
                title: e.Status == StatusCodes.Status409Conflict ? "Action impossible maintenant" : "Demande à revoir",
                detail: e.Message);
        }
    }
}
