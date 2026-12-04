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

    [HttpGet("children/{id}/map")]
    public async Task<ActionResult<MapDto>> Map(string id, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var dto = await _map.GetMapAsync(id, ct);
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

    /// <summary>Deletes a user zone (seeded zones cannot be deleted).</summary>
    [HttpDelete("zones/{zoneId:int}")]
    public async Task<IActionResult> DeleteZone(int zoneId, CancellationToken ct)
    {
        var childId = await _map.GetZoneChildIdAsync(zoneId, ct);
        if (childId is not null && ForbidChild(childId) is { } denied) return denied;
        return await _map.DeleteZoneAsync(zoneId, ct) switch
        {
            ZoneDeleteResult.Deleted => NoContent(),
            ZoneDeleteResult.NotUserZone => Problem(statusCode: StatusCodes.Status409Conflict, title: "Lieu protégé",
                detail: "Seuls les lieux ajoutés à la main peuvent être supprimés."),
            _ => NotFoundProblem("Lieu introuvable."),
        };
    }
}
