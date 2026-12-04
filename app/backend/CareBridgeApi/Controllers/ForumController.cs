using CareBridgeApi.Contracts;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>Entraide forum (spec §3.4, §4.8). Owner: task B4.</summary>
[Route("api/forum")]
public class ForumController : RelaisControllerBase
{
    private readonly IForumService _forum;

    public ForumController(IForumService forum) => _forum = forum;

    /// <summary>Feed. <c>sort</c> = top | recent | foryou; <c>childId</c> drives "Pour vous".</summary>
    [HttpGet("posts")]
    public async Task<ActionResult<List<PostSummaryDto>>> List([FromQuery] ForumQuery query, CancellationToken ct)
    {
        if (query.ChildId is { } childId && ForbidChild(childId) is { } denied) return denied;
        return Ok(await _forum.ListAsync(query, ct));
    }

    [HttpGet("posts/{postId:int}")]
    public async Task<ActionResult<PostDto>> Get(int postId, CancellationToken ct)
    {
        var dto = await _forum.GetAsync(postId, ct);
        return dto is null ? NotFoundProblem("Échange introuvable.") : Ok(dto);
    }

    [HttpPost("posts")]
    public async Task<ActionResult<PostDto>> Create([FromBody] PostCreateDto request, CancellationToken ct)
    {
        try
        {
            return Ok(await _forum.CreatePostAsync(request, ct));
        }
        catch (ForumValidationException e)
        {
            return Invalid(e.Message);
        }
    }

    [HttpPost("posts/{postId:int}/replies")]
    public async Task<ActionResult<ReplyDto>> Reply(int postId, [FromBody] ReplyCreateDto request, CancellationToken ct)
    {
        try
        {
            var dto = await _forum.CreateReplyAsync(postId, request, ct);
            return dto is null ? NotFoundProblem("Échange introuvable.") : Ok(dto);
        }
        catch (ForumValidationException e)
        {
            return Invalid(e.Message);
        }
    }

    private ObjectResult Invalid(string detail) =>
        Problem(statusCode: StatusCodes.Status400BadRequest, title: "Message à revoir", detail: detail);

    /// <summary>Toggles the current persona's like.</summary>
    [HttpPost("posts/{postId:int}/like")]
    public async Task<ActionResult<LikeResultDto>> LikePost(int postId, CancellationToken ct)
    {
        var dto = await _forum.TogglePostLikeAsync(postId, ct);
        return dto is null ? NotFoundProblem("Échange introuvable.") : Ok(dto);
    }

    /// <summary>Toggles the current persona's like.</summary>
    [HttpPost("replies/{replyId:int}/like")]
    public async Task<ActionResult<LikeResultDto>> LikeReply(int replyId, CancellationToken ct)
    {
        var dto = await _forum.ToggleReplyLikeAsync(replyId, ct);
        return dto is null ? NotFoundProblem("Réponse introuvable.") : Ok(dto);
    }
}
