using CareBridgeApi.Contracts;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>Carte: site plan + "Nos lieux" zones (spec §3.4, §4.3). Owner: task B3.</summary>
[Route("api")]
public class MapController : RelaisControllerBase
{
    private readonly IMapService _map;

    public MapController(IMapService map) => _map = map;

    /// <summary>
    /// Site plan + geo map. <paramref name="scope"/>: <c>child</c> (default, this child's episodes) or <c>ditep</c>
    /// (establishment totals on the site plan, thresholds 20 / 50, spec §4.3).
    /// </summary>
    [HttpGet("children/{id}/map")]
    public async Task<ActionResult<MapDto>> Map(string id, [FromQuery] string? scope = null, CancellationToken ct = default)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var dto = await _map.GetMapAsync(id, string.Equals(scope, "ditep", StringComparison.OrdinalIgnoreCase), ct);
        return dto is null ? NotFoundProblem("Enfant introuvable.") : Ok(dto);
    }

    /// <summary>Adds a calm (green) or stress (red) zone.</summary>
    [HttpPost("children/{id}/zones")]
    public async Task<ActionResult<ZoneDto>> CreateZone(string id, [FromBody] ZoneCreateDto request, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        if (request.Kind is not ("calm" or "stress") || string.IsNullOrWhiteSpace(request.Label))
        {
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Lieu invalide",
                detail: "Donnez un nom au lieu et choisissez « lieu qui apaise » ou « lieu difficile ».");
        }
        return Ok(await _map.CreateZoneAsync(id, request, ct));
    }

    /// <summary>
    /// "2 épisodes ici. En faire un lieu difficile ?" (spec §4.3): 204 when no zone is worth proposing around that
    /// point (or, without a point, around the latest located app episode).
    /// </summary>
    [HttpGet("children/{id}/zones/proposal")]
    public async Task<ActionResult<ZoneProposalDto>> ZoneProposal(string id, [FromQuery] double? lat, [FromQuery] double? lng, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var proposal = await _map.GetZoneProposalAsync(id, lat, lng, ct);
        return proposal is null ? NoContent() : Ok(proposal);
    }

    /// <summary>Deletes a user or automatic zone (seeded zones cannot be deleted).</summary>
    [HttpDelete("zones/{zoneId:int}")]
    public async Task<IActionResult> DeleteZone(int zoneId, CancellationToken ct)
    {
        var childId = await _map.GetZoneChildIdAsync(zoneId, ct);
        if (childId is not null && ForbidChild(childId) is { } denied) return denied;
        return await _map.DeleteZoneAsync(zoneId, ct) switch
        {
            ZoneDeleteResult.Deleted => NoContent(),
            ZoneDeleteResult.NotUserZone => Problem(statusCode: StatusCodes.Status409Conflict, title: "Lieu protégé",
                detail: "Seuls les lieux que vous avez ajoutés peuvent être supprimés."),
            _ => NotFoundProblem("Lieu introuvable."),
        };
    }
}
