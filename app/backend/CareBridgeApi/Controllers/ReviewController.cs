using CareBridgeApi.Contracts;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace CareBridgeApi.Controllers;

/// <summary>
/// Referent review of episodes noted in the app (spec §8.2 P1-4): « À relire » on Suivi, « Valider », « Corriger ».
/// Referent only (403 for the parent and the driver), and only for the referent's own children.
/// </summary>
[Route("api")]
public class ReviewController : RelaisControllerBase
{
    private readonly IReviewService _review;

    public ReviewController(IReviewService review) => _review = review;

    /// <summary>APP / FAMILLE episodes of the child that the referent has not read yet, newest first.</summary>
    [HttpGet("children/{id}/episodes/pending")]
    public async Task<ActionResult<List<PendingEpisodeDto>>> Pending(string id, CancellationToken ct)
    {
        if (ForbidNonReferent() is { } notReferent) return notReferent;
        if (ForbidChild(id) is { } denied) return denied;
        return Ok(await _review.GetPendingAsync(id, ct));
    }

    /// <summary>Validates an episode; with <c>draft</c>, applies the referent's corrections first.</summary>
    [HttpPost("episodes/{episodeId:int}/review")]
    public async Task<ActionResult<EpisodeDto>> Review(int episodeId,
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] EpisodeReviewRequestDto? request,
        CancellationToken ct)
    {
        if (ForbidNonReferent() is { } notReferent) return notReferent;
        var childId = await _review.GetEpisodeChildIdAsync(episodeId, ct);
        if (childId is null) return NotFoundProblem("Épisode introuvable.");
        if (ForbidChild(childId) is { } denied) return denied;
        try
        {
            var dto = await _review.ReviewAsync(episodeId, request?.Draft, ct);
            return dto is null ? NotFoundProblem("Épisode introuvable.") : Ok(dto);
        }
        catch (CrisisRequestException e)
        {
            return Problem(statusCode: e.Status, title: "Demande à revoir", detail: e.Message);
        }
    }

    private ActionResult? ForbidNonReferent() =>
        Persona.IsReferent
            ? null
            : Problem(statusCode: StatusCodes.Status403Forbidden, title: "Accès refusé",
                detail: "Seule la personne référente peut relire le journal.");
}
