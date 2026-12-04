using CareBridgeApi.Contracts;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>Acting: "Ça monte" guidance, generic guidance, observations (spec §3.4, §4.6). Owner: task B3.</summary>
[Route("api")]
public class GuidanceController : RelaisControllerBase
{
    private readonly IGuidanceService _guidance;

    public GuidanceController(IGuidanceService guidance) => _guidance = guidance;

    /// <summary>Ranked actions for this child. <paramref name="signs"/>: comma-separated PRE_* codes.</summary>
    [HttpGet("children/{id}/guidance")]
    public async Task<ActionResult<GuidanceDto>> Guidance(string id, [FromQuery] int level = 1,
        [FromQuery] string? signs = null, [FromQuery] string? placeId = null, CancellationToken ct = default)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var dto = await _guidance.GetGuidanceAsync(id, Math.Clamp(level, 1, 3), SplitList(signs), placeId, ct);
        return dto is null ? NotFoundProblem("Enfant introuvable.") : Ok(dto);
    }

    /// <summary>Guidance from global Excel statistics for an age band (6-10 | 11-14 | 15-18).</summary>
    [HttpGet("guidance/generic")]
    public async Task<ActionResult<GuidanceDto>> Generic([FromQuery] string ageBand = "6-10", [FromQuery] int level = 1,
        CancellationToken ct = default) =>
        Ok(await _guidance.GetGenericAsync(ageBand, Math.Clamp(level, 1, 3), ct));

    /// <summary>"Ça aide" / "Pas d'effet" tap (stored in the colleague's CurrentObservations).</summary>
    [HttpPost("children/{id}/observations")]
    public async Task<IActionResult> Observe(string id, [FromBody] ObservationCreateRequest request, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        await _guidance.RecordObservationAsync(id, request, ct);
        return NoContent();
    }

    private static List<string> SplitList(string? csv) =>
        string.IsNullOrWhiteSpace(csv)
            ? new List<string>()
            : csv.Split(new[] { ',', ';' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
}
