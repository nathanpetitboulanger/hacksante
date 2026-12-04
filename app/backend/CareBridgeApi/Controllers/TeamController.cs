using CareBridgeApi.Contracts;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>"L'équipe": establishment insights (spec §8.2 P2-1). Referent persona only.</summary>
[Route("api/team")]
public class TeamController : RelaisControllerBase
{
    private readonly ITeamService _team;

    public TeamController(ITeamService team) => _team = team;

    /// <summary>What the whole incident journal teaches, and the referent's children. 403 for other audiences.</summary>
    [HttpGet("insights")]
    public async Task<ActionResult<TeamInsightsDto>> Insights(CancellationToken ct)
    {
        if (!Persona.IsReferent)
            return Problem(statusCode: StatusCodes.Status403Forbidden, title: "Accès refusé",
                detail: "Cette page est réservée à l’équipe éducative.");
        return Ok(await _team.GetInsightsAsync(Persona.AllowedChildIds, ct));
    }
}
