using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using Microsoft.EntityFrameworkCore;
using static CareBridgeApi.Services.RelaisPhrases;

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

/// <summary>A request the forum refuses, with a French message for the user (→ 400 ProblemDetails).</summary>
public sealed class ForumValidationException : Exception
{
    public ForumValidationException(string message) : base(message) { }
}

public class ForumService : IForumService
{
    private const int ExcerptLength = 160;
    private const int BestReplyExcerptLength = 120;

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

    // ------------------------------------------------------------------
    // Feed
    // ------------------------------------------------------------------

    public async Task<List<PostSummaryDto>> ListAsync(ForumQuery query, CancellationToken ct = default)
    {
        var postsQuery = _db.ForumPosts.AsNoTracking().Include(p => p.Replies).AsQueryable();
        if (!string.IsNullOrWhiteSpace(query.Topic)) postsQuery = postsQuery.Where(p => p.Topic == query.Topic);
        var posts = await postsQuery.ToListAsync(ct);

        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var terms = Fold(query.Q).Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            posts = posts.Where(p =>
            {
                var hay = Fold(p.Title + " " + p.Body + " " + string.Join(" ", p.Replies.Select(r => r.Text))
                               + " " + (p.TriggerCode is null ? string.Empty : _vocab.Label(p.TriggerCode)));
                return terms.All(hay.Contains);
            }).ToList();
        }

        var likes = await LikeCountsAsync(ct);
        var summaries = posts.Select(p => (Post: p, Dto: Summary(p, likes))).ToList();

        var sort = (query.Sort ?? (query.ChildId is null ? "top" : "foryou")).Trim().ToLowerInvariant();
        if (sort == "foryou" && query.ChildId is not null)
        {
            var profile = await ForYouProfileAsync(query.ChildId, ct);
            if (profile is not null)
            {
                var maxLikes = Math.Max(1, summaries.Max(s => (int?)s.Dto.Likes) ?? 1);
                return summaries
                    .Select(s =>
                    {
                        var (score, reason) = ForYou(s.Post, s.Dto.Likes, maxLikes, profile);
                        s.Dto.ForYouReason = reason;
                        return (s.Dto, Score: score);
                    })
                    .OrderByDescending(x => x.Score)
                    .ThenByDescending(x => x.Dto.CreatedOn)
                    .Select(x => x.Dto)
                    .ToList();
            }
        }

        return (sort == "recent"
                ? summaries.OrderByDescending(s => s.Dto.CreatedOn)
                : summaries.OrderByDescending(s => s.Dto.Likes).ThenByDescending(s => s.Dto.CreatedOn))
            .Select(s => s.Dto)
            .ToList();
    }

    // ------------------------------------------------------------------
    // "Pour vous" (§5.7): likesNormalised + trigger match + age band match
    // ------------------------------------------------------------------

    private sealed record ForYouProfile(
        string FirstName, string? Sex, string? AgeBand,
        Dictionary<string, int> TopObserved, int MaxObserved, HashSet<string> FileTriggers);

    private async Task<ForYouProfile?> ForYouProfileAsync(string childId, CancellationToken ct)
    {
        var child = await _db.ChildProfiles.AsNoTracking().FirstOrDefaultAsync(c => c.ChildId == childId, ct);
        if (child is null) return null;

        // Observed triggers from every source (Excel, family, app), "not identified" excluded.
        var now = _clock.LiveNow;
        var observed = (await _db.Incidents.AsNoTracking()
                .Where(i => i.ChildId == childId && i.TriggerCode != null && i.TriggerCode != "NON_IDENTIFIE" && i.IncidentDate <= now)
                .Select(i => i.TriggerCode!)
                .ToListAsync(ct))
            .GroupBy(c => c)
            .OrderByDescending(g => g.Count()).ThenBy(g => g.Key, StringComparer.Ordinal)
            .Take(3)
            .ToDictionary(g => g.Key, g => g.Count());

        var age = child.AgeAtStart ?? (child.BirthYear is int y ? 2025 - y : (int?)null);
        return new ForYouProfile(
            child.FirstName, child.Sex, age is null ? null : AgeBand(age.Value),
            observed, observed.Count == 0 ? 0 : observed.Values.Max(),
            PersonaContext.SplitCodes(child.KnownTriggerCodes).ToHashSet(StringComparer.OrdinalIgnoreCase));
    }

    /// <summary>
    /// Spec §5.7: likesNormalised + 3 × [trigger ∈ top-3 observed] + 2 × [trigger ∈ file] + 1 × [age band].
    /// Decision (B4): the trigger term is the larger of the two (no double counting of the same reason), and the
    /// observed term is weighted by how often it happened (3 × count / max count), so the trigger the child reacts
    /// to most (for Axel the adult's absence, 7 episodes, not in his file) ranks first.
    /// </summary>
    private (double Score, string? Reason) ForYou(ForumPost p, int likes, int maxLikes, ForYouProfile child)
    {
        var score = (double)likes / maxLikes;
        string? reason = null;
        var name = child.FirstName;

        if (p.TriggerCode is { } trig && trig != "NON_IDENTIFIE")
        {
            var observedTerm = child.TopObserved.TryGetValue(trig, out var n) && child.MaxObserved > 0
                ? 3.0 * n / child.MaxObserved : 0;
            var fileTerm = child.FileTriggers.Contains(trig) ? 2.0 : 0;
            var phrase = ReactsTo(trig, _vocab.Label(trig, "DECLENCHEUR"));
            if (observedTerm > 0 && observedTerm >= fileTerm)
            {
                score += observedTerm;
                reason = $"Parce {Elide("que", name)} réagit {phrase}.";
            }
            else if (fileTerm > 0)
            {
                score += fileTerm;
                var pronoun = Pronouns.For(child.Sex).Subject;
                reason = $"Noté dans le dossier {Elide("de", name)}{Thin}: {pronoun} réagit {phrase}.";
            }
        }

        if (child.AgeBand is not null && p.AgeBand == child.AgeBand)
        {
            score += 1;
            reason ??= $"Des enfants du même âge {Elide("que", name)}.";
        }
        return (score, reason);
    }

    // ------------------------------------------------------------------
    // Post page
    // ------------------------------------------------------------------

    public async Task<PostDto?> GetAsync(int postId, CancellationToken ct = default)
    {
        var post = await _db.ForumPosts.AsNoTracking().Include(p => p.Replies)
            .FirstOrDefaultAsync(p => p.Id == postId, ct);
        if (post is null) return null;
        return Detail(post, await LikeCountsAsync(ct));
    }

    private PostDto Detail(ForumPost post, LikeCounts likes)
    {
        var s = Summary(post, likes);
        var replies = post.Replies
            .Select(r => Reply(r, likes))
            .OrderByDescending(r => r.Likes)
            .ThenBy(r => r.CreatedOn)
            .ToList();
        return new PostDto
        {
            Id = s.Id,
            Topic = s.Topic,
            Title = s.Title,
            Excerpt = s.Excerpt,
            Author = s.Author,
            Likes = s.Likes,
            LikedByMe = s.LikedByMe,
            ReplyCount = s.Replies,
            BestReplyExcerpt = s.BestReplyExcerpt,
            ValidatedByPro = s.ValidatedByPro,
            CreatedOn = s.CreatedOn,
            FromDataset = s.FromDataset,
            Body = post.Body,
            Situation = post.TriggerCode is null
                ? null
                : new PostSituationDto
                {
                    Trigger = _vocab.Code(post.TriggerCode, "DECLENCHEUR"),
                    AgeBand = post.AgeBand,
                    Place = post.PlaceId is null ? null : _vocab.Place(post.PlaceId),
                },
            Replies = replies,
        };
    }

    // ------------------------------------------------------------------
    // Writing (as the current persona)
    // ------------------------------------------------------------------

    public async Task<PostDto> CreatePostAsync(PostCreateDto request, CancellationToken ct = default)
    {
        var persona = RequirePersona();
        var title = (request.Title ?? string.Empty).Trim();
        var body = (request.Body ?? string.Empty).Trim();
        var topic = (request.Topic ?? string.Empty).Trim();

        if (!_vocab.ForumTopics.Any(t => t.Id == topic))
            throw new ForumValidationException("Choisissez un thème pour votre message.");
        if (title.Length < 3) throw new ForumValidationException("Donnez un titre à votre message.");
        if (title.Length > 200) throw new ForumValidationException("Le titre est un peu long (200 caractères au plus).");
        if (body.Length < 1) throw new ForumValidationException("Écrivez votre message.");
        if (body.Length > 4000) throw new ForumValidationException("Le message est un peu long (4 000 caractères au plus).");
        await GuardNamesAsync(title + " " + body, ct);

        var post = new ForumPost
        {
            Topic = topic,
            Title = title,
            Body = body,
            AuthorName = persona.FirstName,
            AuthorBadge = BadgeFor(persona),
            AuthorRoleLabel = PublicRoleLabel(persona),
            AuthorAvatarSeed = persona.AvatarSeed,
            PersonaId = persona.PersonaId,
            AuthorStaffId = persona.StaffId,
            ValidatedByPro = false,
            FromDataset = false,
            CreatedAt = _clock.LiveNow,
            Source = "user",
        };
        _db.ForumPosts.Add(post);
        await _db.SaveChangesAsync(ct);
        return Detail(post, await LikeCountsAsync(ct));
    }

    public async Task<ReplyDto?> CreateReplyAsync(int postId, ReplyCreateDto request, CancellationToken ct = default)
    {
        var persona = RequirePersona();
        if (!await _db.ForumPosts.AnyAsync(p => p.Id == postId, ct)) return null;

        var text = (request.Text ?? string.Empty).Trim();
        if (text.Length < 1) throw new ForumValidationException("Écrivez votre réponse.");
        if (text.Length > 4000) throw new ForumValidationException("La réponse est un peu longue (4 000 caractères au plus).");
        var strategy = string.IsNullOrWhiteSpace(request.StrategyCode) ? null : request.StrategyCode.Trim();
        if (strategy is not null && _vocab.Find(strategy, "DESESCALADE") is null)
            throw new ForumValidationException("Cette idée n'est pas dans la liste des façons d'apaiser.");
        await GuardNamesAsync(text, ct);

        var reply = new ForumReply
        {
            PostId = postId,
            Text = text,
            AuthorName = persona.FirstName,
            AuthorBadge = BadgeFor(persona),
            AuthorRoleLabel = PublicRoleLabel(persona),
            AuthorAvatarSeed = persona.AvatarSeed,
            PersonaId = persona.PersonaId,
            AuthorStaffId = persona.StaffId,
            StrategyCode = strategy,
            // The referent persona is a trained professional (Excel P10, formation_desescalade = OUI).
            ValidatedByPro = persona.Audience == Audiences.Referent,
            CreatedAt = _clock.LiveNow,
            Source = "user",
        };
        _db.ForumReplies.Add(reply);
        await _db.SaveChangesAsync(ct);
        return Reply(reply, await LikeCountsAsync(ct));
    }

    public async Task<LikeResultDto?> TogglePostLikeAsync(int postId, CancellationToken ct = default)
    {
        var persona = RequirePersona();
        var post = await _db.ForumPosts.AsNoTracking().FirstOrDefaultAsync(p => p.Id == postId, ct);
        if (post is null) return null;

        var mine = await _db.ForumLikes.FirstOrDefaultAsync(l => l.PostId == postId && l.PersonaId == persona.PersonaId, ct);
        if (mine is null)
            _db.ForumLikes.Add(new ForumLike { PersonaId = persona.PersonaId, PostId = postId, CreatedAt = _clock.LiveNow });
        else
            _db.ForumLikes.Remove(mine);
        await _db.SaveChangesAsync(ct);

        var count = await _db.ForumLikes.CountAsync(l => l.PostId == postId, ct);
        return new LikeResultDto { Likes = post.BaseLikes + count, LikedByMe = mine is null };
    }

    public async Task<LikeResultDto?> ToggleReplyLikeAsync(int replyId, CancellationToken ct = default)
    {
        var persona = RequirePersona();
        var reply = await _db.ForumReplies.AsNoTracking().FirstOrDefaultAsync(r => r.Id == replyId, ct);
        if (reply is null) return null;

        var mine = await _db.ForumLikes.FirstOrDefaultAsync(l => l.ReplyId == replyId && l.PersonaId == persona.PersonaId, ct);
        if (mine is null)
            _db.ForumLikes.Add(new ForumLike { PersonaId = persona.PersonaId, ReplyId = replyId, CreatedAt = _clock.LiveNow });
        else
            _db.ForumLikes.Remove(mine);
        await _db.SaveChangesAsync(ct);

        var count = await _db.ForumLikes.CountAsync(l => l.ReplyId == replyId, ct);
        return new LikeResultDto { Likes = reply.BaseLikes + count, LikedByMe = mine is null };
    }

    // ------------------------------------------------------------------
    // Mapping
    // ------------------------------------------------------------------

    private sealed class LikeCounts
    {
        public Dictionary<int, int> Posts { get; init; } = new();
        public Dictionary<int, int> Replies { get; init; } = new();
        public HashSet<int> MyPosts { get; init; } = new();
        public HashSet<int> MyReplies { get; init; } = new();
    }

    private async Task<LikeCounts> LikeCountsAsync(CancellationToken ct)
    {
        var rows = await _db.ForumLikes.AsNoTracking()
            .Select(l => new { l.PostId, l.ReplyId, l.PersonaId })
            .ToListAsync(ct);
        var me = _persona.PersonaId;
        return new LikeCounts
        {
            Posts = rows.Where(r => r.PostId is not null).GroupBy(r => r.PostId!.Value).ToDictionary(g => g.Key, g => g.Count()),
            Replies = rows.Where(r => r.ReplyId is not null).GroupBy(r => r.ReplyId!.Value).ToDictionary(g => g.Key, g => g.Count()),
            MyPosts = rows.Where(r => r.PostId is not null && r.PersonaId == me).Select(r => r.PostId!.Value).ToHashSet(),
            MyReplies = rows.Where(r => r.ReplyId is not null && r.PersonaId == me).Select(r => r.ReplyId!.Value).ToHashSet(),
        };
    }

    private PostSummaryDto Summary(ForumPost p, LikeCounts likes)
    {
        var best = p.Replies
            .OrderByDescending(r => r.BaseLikes + likes.Replies.GetValueOrDefault(r.Id))
            .ThenBy(r => r.CreatedAt)
            .FirstOrDefault();
        return new PostSummaryDto
        {
            Id = p.Id,
            Topic = p.Topic,
            Title = p.Title,
            Excerpt = Excerpt(p.Body, ExcerptLength),
            Author = Author(p.AuthorName, p.AuthorBadge, p.AuthorRoleLabel, p.AuthorAvatarSeed),
            Likes = p.BaseLikes + likes.Posts.GetValueOrDefault(p.Id),
            LikedByMe = likes.MyPosts.Contains(p.Id),
            Replies = p.Replies.Count,
            BestReplyExcerpt = best is null ? null : Excerpt(FirstLine(best.Text), BestReplyExcerptLength),
            ValidatedByPro = p.ValidatedByPro || p.Replies.Any(r => r.ValidatedByPro),
            CreatedOn = p.CreatedAt,
            FromDataset = p.FromDataset,
        };
    }

    private ReplyDto Reply(ForumReply r, LikeCounts likes) => new()
    {
        Id = r.Id,
        Author = Author(r.AuthorName, r.AuthorBadge, r.AuthorRoleLabel, r.AuthorAvatarSeed),
        Text = r.Text,
        Strategy = r.StrategyCode is null ? null : _vocab.Code(r.StrategyCode, "DESESCALADE"),
        Evidence = r.EvidenceTried is int tried ? new ReplyEvidenceDto { Helped = r.EvidenceHelped ?? 0, Tried = tried } : null,
        Likes = r.BaseLikes + likes.Replies.GetValueOrDefault(r.Id),
        LikedByMe = likes.MyReplies.Contains(r.Id),
        ValidatedByPro = r.ValidatedByPro,
        CreatedOn = r.CreatedAt,
    };

    private static AuthorDto Author(string name, string badge, string? roleLabel, string? seed) => new()
    {
        Name = name,
        Badge = badge,
        RoleLabel = roleLabel,
        AvatarSeed = string.IsNullOrWhiteSpace(seed) ? Fold(name) : seed,
    };

    private static string FirstLine(string text)
    {
        var line = text.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).FirstOrDefault() ?? text;
        var dot = line.IndexOf(". ", StringComparison.Ordinal);
        return dot > 0 ? line[..(dot + 1)] : line;
    }

    /// <summary>
    /// Role shown on the forum without the child's name (moderation rule §4.8):
    /// "Maman d'Axel" → "Maman".
    /// </summary>
    private static string PublicRoleLabel(Persona p) =>
        System.Text.RegularExpressions.Regex.Replace(p.RoleLabel ?? string.Empty, @"\s+(d['’]\s?|de\s+|du\s+)\p{Lu}[\p{L}-]*$", string.Empty).Trim();

    private static string BadgeFor(Persona p) => p.Audience == Audiences.Parent ? "parent" : "pro";

    private Persona RequirePersona() =>
        _persona.Persona ?? throw new ForumValidationException("Choisissez un profil pour participer.");

    /// <summary>Moderation rule (§4.8): no child's first name in forum text.</summary>
    private async Task GuardNamesAsync(string text, CancellationToken ct)
    {
        var names = await _db.ChildProfiles.AsNoTracking().Select(c => c.FirstName).ToListAsync(ct);
        if (names.Count == 0) return;
        var m = FirstNamesRegex(names).Match(text);
        if (m.Success)
            throw new ForumValidationException(
                $"Pour protéger les enfants, retirez le prénom {Quote(m.Value)} de votre message. Pas de nom, pas de détail qui permette de reconnaître un enfant.");
    }
}
