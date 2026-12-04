using System.Net;
using System.Runtime.CompilerServices;
using System.Text.Json.Nodes;
using CareBridgeApi.Services;
using Microsoft.Extensions.Options;

namespace CareBridgeApi.Tests;

/// <summary>Réponse de l’assistant d’aide en flux (une phrase par ligne), mêmes garde-fous.</summary>
public class HelpStreamTests : IClassFixture<HelpFactory>
{
    private const string Safety =
        "Si quelqu’un est blessé ou en danger, appelez le 15, le 17 ou le 112 : les numéros sont en bas de l’écran. Restez près de lui et parlez-lui calmement. Un accompagnateur est prévenu.";

    private readonly HelpFactory _factory;
    private readonly HttpClient _nadia, _valerie;

    public HelpStreamTests(HelpFactory factory)
    {
        _factory = factory;
        _nadia = factory.ClientAs("nadia");
        _valerie = factory.ClientAs("valerie");
    }

    private static async Task<int> Create(HttpClient client) =>
        (await client.PostApiAsync("/children/J067/help-requests")).EnsureOk().J.Int("id");

    private static async Task<(HttpStatusCode Status, List<JsonNode> Lines)> Stream(HttpClient client, int id, string text)
    {
        var r = await client.PostApiAsync($"/help-requests/{id}/messages/stream",
            new { messages = new[] { new { role = "user", text } } });
        var lines = r.Status == HttpStatusCode.OK
            ? r.Raw.Split('\n', StringSplitOptions.RemoveEmptyEntries).Select(l => JsonNode.Parse(l)!).ToList()
            : new List<JsonNode>();
        return (r.Status, lines);
    }

    [Fact]
    public async Task Sentences_arrive_one_per_line_cut_to_three()
    {
        var id = await Create(_nadia);
        _factory.Chat.Answer = u => u == "flux phrases" ? "Restez calme. Parlez doucement. Je suis là. Quatrième phrase." : "Bien.";

        var (status, lines) = await Stream(_nadia, id, "flux phrases");

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal(new[] { "Restez calme.", "Parlez doucement.", "Je suis là." }, lines.Select(l => l.Str("text")));
        Assert.All(lines, l => Assert.Equal("ai", l.Str("mode")));
    }

    [Fact]
    public async Task Danger_is_one_safety_line_without_model()
    {
        var id = await Create(_nadia);

        var (_, lines) = await Stream(_nadia, id, "Il saigne beaucoup (flux)");

        var line = Assert.Single(lines);
        Assert.Equal("safety", line.Str("mode"));
        Assert.Equal(Safety, line.Str("text"));
        Assert.DoesNotContain(_factory.Chat.Asked, a => a.User == "Il saigne beaucoup (flux)");
    }

    [Fact]
    public async Task Avoid_violation_replaces_with_scripted()
    {
        var id = await Create(_nadia);
        _factory.Chat.Answer = u => u == "flux isol" ? "Restez calme. Isolez-le dans sa chambre." : "Bien.";

        var (_, lines) = await Stream(_nadia, id, "flux isol");

        Assert.Equal("Restez calme.", lines[0].Str("text"));
        var last = lines[^1];
        Assert.Equal("scripted", last.Str("mode"));
        Assert.True(last["replace"]!.GetValue<bool>());
        Assert.EndsWith("Je reste avec vous en attendant l’accompagnateur.", last.Str("text"));
        Assert.DoesNotContain(lines, l => l.Str("text")!.Contains("Isolez"));
    }

    [Fact]
    public async Task Model_down_gives_one_scripted_line()
    {
        var id = await Create(_nadia);
        _factory.Chat.Answer = u => u == "flux panne" ? null : "Bien.";

        var (status, lines) = await Stream(_nadia, id, "flux panne");

        Assert.Equal(HttpStatusCode.OK, status);
        var line = Assert.Single(lines);
        Assert.Equal("scripted", line.Str("mode"));
    }

    [Fact]
    public async Task Other_persona_403_and_closed_409()
    {
        var id = await Create(_nadia);
        Assert.Equal(HttpStatusCode.Forbidden, (await Stream(_valerie, id, "Bonjour")).Status);

        (await _nadia.PostApiAsync($"/help-requests/{id}/close")).EnsureOk();
        Assert.Equal(HttpStatusCode.Conflict, (await Stream(_nadia, id, "Bonjour")).Status);
    }

    /// <summary>Modèle qui renvoie sa réponse en petits morceaux coupés au milieu des mots.</summary>
    private sealed class ChunkedModel : IChatModel
    {
        private readonly string[] _chunks;
        public ChunkedModel(params string[] chunks) => _chunks = chunks;
        public Task<string?> ChatAsync(string system, IReadOnlyList<ChatTurn> turns, CancellationToken ct) =>
            Task.FromResult<string?>(string.Concat(_chunks));

        public async IAsyncEnumerable<string> StreamAsync(string system, IReadOnlyList<ChatTurn> turns,
            [EnumeratorCancellation] CancellationToken ct)
        {
            foreach (var c in _chunks)
            {
                await Task.Yield();
                yield return c;
            }
        }
    }

    [Fact]
    public async Task Chunks_are_regrouped_into_sentences()
    {
        var chat = new GuardedChat(new ChunkedModel("Rest", "ez cal", "me. Par", "lez-lui « dou", "cement ». Fin sans point"),
            Options.Create(new AssistantOptions { Enabled = true }));
        var request = new GuardedChatRequest("sys", new[] { new ChatTurn("user", "Bonjour") }, Array.Empty<string>(),
            "danger", () => "scripté", 3);

        var texts = new List<string>();
        await foreach (var e in chat.StreamAsync(request, CancellationToken.None)) texts.Add(e.Text);

        Assert.Equal(new[] { "Restez calme.", "Parlez-lui « doucement ».", "Fin sans point" }, texts);
    }

    [Fact]
    public async Task Prime_warms_help_prompt_without_creating_a_request()
    {
        var before = (await _valerie.GetApiAsync("/help-requests/incoming")).EnsureOk().J.AsArray().Count;

        var response = await _nadia.PostApiAsync("/children/J067/help-requests/prime");

        Assert.Equal(HttpStatusCode.Accepted, response.Status);
        for (var i = 0; i < 50 && !_factory.Chat.Asked.Any(a => a.System.Contains("en attendant un accompagnateur")); i++) await Task.Delay(20);
        Assert.Contains(_factory.Chat.Asked, a => a.System.Contains("en attendant un accompagnateur"));
        Assert.Equal(before, (await _valerie.GetApiAsync("/help-requests/incoming")).EnsureOk().J.AsArray().Count);
    }
}
