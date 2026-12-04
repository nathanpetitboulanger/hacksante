using CareBridgeApi.Contracts;
using CareBridgeApi.Data;

namespace CareBridgeApi.Services;

/// <summary>Entraide: list, sort, "Pour vous", detail, post, reply, like (spec §4.8, §5.7). Owner: task B4.</summary>
public interface IForumService
{
    Task<List<PostSummaryDto>> ListAsync(ForumQuery query, CancellationToken ct = default);

    /// <summary>Null when the post does not exist.</summary>
    Task<PostDto?> GetAsync(int postId, CancellationToken ct = default);

    /// <summary>Posted as the current persona.</summary>
    Task<PostDto> CreatePostAsync(PostCreateDto request, CancellationToken ct = default);

    /// <summary>Null when the post does not exist.</summary>
    Task<ReplyDto?> CreateReplyAsync(int postId, ReplyCreateDto request, CancellationToken ct = default);

    /// <summary>Toggle; null when the post does not exist.</summary>
    Task<LikeResultDto?> TogglePostLikeAsync(int postId, CancellationToken ct = default);

    /// <summary>Toggle; null when the reply does not exist.</summary>
    Task<LikeResultDto?> ToggleReplyLikeAsync(int replyId, CancellationToken ct = default);
}

public class ForumService : IForumService
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;

    public ForumService(CareBridgeDbContext db, IClock clock, Vocab vocab, PersonaContext persona)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _persona = persona;
    }

    public Task<List<PostSummaryDto>> ListAsync(ForumQuery query, CancellationToken ct = default) =>
        Task.FromResult(new List<PostSummaryDto>()); // B4

    public Task<PostDto?> GetAsync(int postId, CancellationToken ct = default) =>
        throw new NotImplementedException("B4: post detail");

    public Task<PostDto> CreatePostAsync(PostCreateDto request, CancellationToken ct = default) =>
        throw new NotImplementedException("B4: create post");

    public Task<ReplyDto?> CreateReplyAsync(int postId, ReplyCreateDto request, CancellationToken ct = default) =>
        throw new NotImplementedException("B4: create reply");

    public Task<LikeResultDto?> TogglePostLikeAsync(int postId, CancellationToken ct = default) =>
        throw new NotImplementedException("B4: like post");

    public Task<LikeResultDto?> ToggleReplyLikeAsync(int replyId, CancellationToken ct = default) =>
        throw new NotImplementedException("B4: like reply");
}
