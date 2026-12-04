using System.Net;

namespace CareBridgeApi.Tests;

/// <summary>Chatbot interne (bouton 💬): mêmes garde-fous que l’aide, vue de la persona, validation, accès.</summary>
public class ChatAssistantTests : IClassFixture<HelpFactory>
{
    private const string Danger =
        "Si quelqu’un est en danger, appuyez sur « Je veux de l’aide » ou appelez le 15, le 17 ou le 112.";
    private const string Unavailable = "Je ne peux pas répondre pour l’instant. Réessayez dans un moment.";

    private readonly HelpFactory _factory;
    private readonly HttpClient _nadia, _karim, _valerie;

    public ChatAssistantTests(HelpFactory factory)
    {
        _factory = factory;
        _nadia = factory.ClientAs("nadia");
        _karim = factory.ClientAs("karim");
        _valerie = factory.ClientAs("valerie");
    }

    private static object Say(params (string Role, string Text)[] turns) =>
        new { messages = turns.Select(t => new { role = t.Role, text = t.Text }).ToArray() };

    private static Task<ApiResponse> Chat(HttpClient client, string text, string child = "J067") =>
        client.PostApiAsync($"/children/{child}/chat", Say(("user", text)));

    [Fact]
    public async Task Danger_points_to_help_without_model()
    {
        var reply = (await Chat(_nadia, "Il saigne du nez")).EnsureOk().J;

        Assert.Equal("safety", reply.Str("mode"));
        Assert.Equal(Danger, reply.Str("reply"));
        Assert.DoesNotContain(_factory.Chat.Asked, a => a.User == "Il saigne du nez");
    }

    [Fact]
    public async Task Avoid_violation_replaced()
    {
        _factory.Chat.Answer = u => u == "Que faire quand il hurle ?" ? "Isolez-le dans sa chambre." : "Bien.";

        var reply = (await Chat(_nadia, "Que faire quand il hurle ?")).EnsureOk().J;

        Assert.Equal("scripted", reply.Str("mode"));
        Assert.DoesNotContain("Isolez", reply.Str("reply"));
    }

    [Fact]
    public async Task Disabled_or_down_gives_unavailable()
    {
        _factory.Chat.Answer = u => u == "Tu es là ?" ? null : "Bien.";

        var response = await Chat(_nadia, "Tu es là ?");

        Assert.Equal(HttpStatusCode.OK, response.Status);
        Assert.Equal("scripted", response.J.Str("mode"));
        Assert.Equal(Unavailable, response.J.Str("reply"));
    }

    [Fact]
    public async Task Cut_to_four_sentences()
    {
        _factory.Chat.Answer = u => u == "Explique la carte" ? "Un. Deux. Trois. Quatre. Cinq. Six." : "Bien.";

        var reply = (await Chat(_nadia, "Explique la carte")).EnsureOk().J;

        Assert.Equal("ai", reply.Str("mode"));
        Assert.Equal("Un. Deux. Trois. Quatre.", reply.Str("reply"));
    }

    [Fact]
    public async Task Karim_prompt_is_reduced()
    {
        _factory.Chat.Answer = _ => "Bien.";
        (await Chat(_nadia, "Parle-moi de lui (nadia)")).EnsureOk();
        var nadiaSystem = _factory.Chat.Asked.Last(a => a.User == "Parle-moi de lui (nadia)").System;
        (await Chat(_karim, "Parle-moi de lui (karim)")).EnsureOk();
        var karimSystem = _factory.Chat.Asked.Last(a => a.User == "Parle-moi de lui (karim)").System;

        Assert.Contains("met en difficulté", nadiaSystem);
        Assert.DoesNotContain("met en difficulté", karimSystem);
        Assert.Contains("Ça monte", karimSystem);
    }

    [Fact]
    public async Task Forbidden_child_403()
    {
        async Task<HashSet<string>> Ids(HttpClient c) =>
            (await c.GetApiAsync("/children")).EnsureOk().J.Items().Select(x => x.Str("childId") ?? x.Str("id")!).ToHashSet();
        var karimIds = await Ids(_karim);
        var hidden = (await Ids(_valerie)).First(c => !karimIds.Contains(c));

        Assert.Equal(HttpStatusCode.Forbidden, (await Chat(_karim, "Bonjour", hidden)).Status);
    }

    [Theory]
    [InlineData(1001, "user")]
    [InlineData(10, "assistant")]
    public async Task Too_long_message_400(int length, string lastRole)
    {
        var response = await _nadia.PostApiAsync("/children/J067/chat", Say((lastRole, new string('a', length))));

        Assert.Equal(HttpStatusCode.BadRequest, response.Status);
    }

    [Fact]
    public async Task Prime_warms_model_with_chat_prompt()
    {
        var response = await _nadia.PostApiAsync("/children/J067/chat/prime");

        Assert.Equal(HttpStatusCode.Accepted, response.Status);
        for (var i = 0; i < 50 && !_factory.Chat.Asked.Any(a => a.System.Contains("Les onglets de l’app")); i++) await Task.Delay(20);
        Assert.Contains(_factory.Chat.Asked, a => a.System.Contains("Les onglets de l’app"));
    }

    [Fact]
    public async Task Prime_forbidden_child_403()
    {
        async Task<HashSet<string>> Ids(HttpClient c) =>
            (await c.GetApiAsync("/children")).EnsureOk().J.Items().Select(x => x.Str("childId") ?? x.Str("id")!).ToHashSet();
        var karimIds = await Ids(_karim);
        var hidden = (await Ids(_valerie)).First(c => !karimIds.Contains(c));

        Assert.Equal(HttpStatusCode.Forbidden, (await _karim.PostApiAsync($"/children/{hidden}/chat/prime")).Status);
    }
}
