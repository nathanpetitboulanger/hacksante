using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using CareBridgeApi.Data;

namespace CareBridgeApi.Tests;

/// <summary>B4: « Entraide » forum seeded from the Excel, anonymised (spec §4.8, §5.7).</summary>
public class ForumTests : IClassFixture<RelaisFactory>
{
    private readonly HttpClient _nadia;

    public ForumTests(RelaisFactory factory) => _nadia = factory.ClientAs("nadia");

    /// <summary>The 78 fictitious first names of the Excel, matched as whole words (letters only around them).</summary>
    private static readonly Lazy<(int Count, Regex Pattern)> FirstNames = new(() =>
    {
        using var jeunes = JsonDocument.Parse(File.ReadAllText(SeedFiles.Excel("jeunes.json")));
        var names = jeunes.RootElement.EnumerateArray()
            .Select(r => r.GetProperty("prenom_fictif").GetString()!)
            .Distinct()
            .ToList();
        var alternation = string.Join("|", names.OrderByDescending(n => n.Length).Select(Regex.Escape));
        return (names.Count, new Regex($@"(?<!\p{{L}})(?:{alternation})(?!\p{{L}})", RegexOptions.CultureInvariant));
    });

    [Fact]
    public async Task Seeded_forum_has_enough_posts_ordered_by_likes()
    {
        var top = (await _nadia.GetApiAsync("/forum/posts?sort=top")).EnsureOk().J.Items().ToList();

        Assert.True(top.Count >= 30, $"{top.Count} posts");
        var likes = top.Select(p => p.Int("likes")).ToList();
        Assert.Equal(likes.OrderByDescending(l => l), likes);
    }

    [Fact]
    public async Task No_post_or_reply_text_names_a_young_person()
    {
        var (count, pattern) = FirstNames.Value;
        Assert.Equal(78, count);

        var top = (await _nadia.GetApiAsync("/forum/posts?sort=top")).EnsureOk().J.Items().ToList();
        Assert.NotEmpty(top);
        var leaks = new List<string>();
        var datasetPosts = 0;
        foreach (var summary in top)
        {
            var id = summary.Int("id");
            var post = (await _nadia.GetApiAsync($"/forum/posts/{id}")).EnsureOk().J;
            if (post["fromDataset"]?.GetValue<bool>() == true) datasetPosts++;

            // Only texts: author names are personas (the driver persona is « Karim », like the young person J040).
            var texts = new List<string?> { post.Str("title"), post.Str("body"), post.Str("excerpt"), post.Str("bestReplyExcerpt") };
            texts.AddRange(post["replies"].Items().Select(r => r.Str("text")));
            foreach (var text in texts.Where(t => !string.IsNullOrEmpty(t)))
            {
                var match = pattern.Match(text!);
                if (match.Success) leaks.Add($"post {id}: « {match.Value} » in « {text![..Math.Min(text.Length, 80)]} »");
            }
        }

        Assert.True(datasetPosts >= 25, $"{datasetPosts} posts come from the dataset");
        Assert.True(leaks.Count == 0, string.Join("\n", leaks));
    }

    [Fact]
    public async Task For_you_starts_with_Axel_top_trigger()
    {
        var forYou = (await _nadia.GetApiAsync("/forum/posts?sort=foryou&childId=J067")).EnsureOk().J.Items().ToList();
        Assert.NotEmpty(forYou);
        Assert.StartsWith("Parce qu", forYou[0].Str("forYouReason"));

        var first = (await _nadia.GetApiAsync($"/forum/posts/{forYou[0].Int("id")}")).EnsureOk().J;
        Assert.Equal("DEC_CHANGEMENT_REFERENT", first["situation"]?["trigger"].Str("code"));
    }

    [Fact]
    public async Task A_new_post_naming_a_child_is_refused()
    {
        var response = await _nadia.PostApiAsync("/forum/posts",
            new { topic = "soir", title = "Question", body = "Axel ne veut pas dormir." });
        Assert.Equal(HttpStatusCode.BadRequest, response.Status);
    }
}
