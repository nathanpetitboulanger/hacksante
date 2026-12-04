using System.Net;
using System.Text.Json.Nodes;
using CareBridgeApi.Services;
using Microsoft.Extensions.Options;

namespace CareBridgeApi.Tests;

/// <summary>Assistant d’aide: garde-fous (danger, « À éviter », longueur), repli scripté, accès.</summary>
public class HelpAssistantTests : IClassFixture<HelpFactory>
{
    private const string Safety =
        "Si quelqu’un est blessé ou en danger, appelez le 15, le 17 ou le 112 : les numéros sont en bas de l’écran. Restez près de lui et parlez-lui calmement. Un accompagnateur est prévenu.";
    private const string GreetingNotified =
        "Je suis l’assistant de Relais, une intelligence artificielle. Un accompagnateur est prévenu et va vous rappeler. Que se passe-t-il ?";

    private readonly HelpFactory _factory;
    private readonly HttpClient _nadia, _karim, _valerie;

    public HelpAssistantTests(HelpFactory factory)
    {
        _factory = factory;
        _nadia = factory.ClientAs("nadia");
        _karim = factory.ClientAs("karim");
        _valerie = factory.ClientAs("valerie");
    }

    private static async Task<int> CreateAs(HttpClient client) =>
        (await client.PostApiAsync("/children/J067/help-requests")).EnsureOk().J.Int("id");

    private static object Say(params (string Role, string Text)[] turns) =>
        new { messages = turns.Select(t => new { role = t.Role, text = t.Text }).ToArray() };

    private static Task<ApiResponse> Post(HttpClient client, int id, params (string, string)[] turns) =>
        client.PostApiAsync($"/help-requests/{id}/messages", Say(turns));

    [Theory]
    [InlineData("Il s’est BLESSÉ au bras")]
    [InlineData("Il saigne")]
    public async Task Danger_word_gives_safety_without_calling_model(string text)
    {
        var id = await CreateAs(_nadia);

        var reply = (await Post(_nadia, id, ("user", text))).EnsureOk().J;

        Assert.Equal("safety", reply.Str("mode"));
        Assert.Equal(Safety, reply.Str("reply"));
        Assert.DoesNotContain(_factory.Chat.Asked, a => a.User == text);
    }

    [Fact]
    public async Task Avoid_violation_is_replaced()
    {
        var id = await CreateAs(_nadia);
        _factory.Chat.Answer = _ => "Isolez-le dans un coin.";

        var reply = (await Post(_nadia, id, ("user", "Il crie et tape dans les murs"))).EnsureOk().J;

        Assert.Equal("scripted", reply.Str("mode"));
        Assert.DoesNotContain("Isolez", reply.Str("reply"));
        Assert.EndsWith("Je reste avec vous en attendant l’accompagnateur.", reply.Str("reply"));
    }

    [Fact]
    public async Task Model_down_gives_scripted()
    {
        var id = await CreateAs(_nadia);
        _factory.Chat.Answer = _ => null;

        var response = await Post(_nadia, id, ("user", "Il tape dans les murs"));

        Assert.Equal(HttpStatusCode.OK, response.Status);
        Assert.Equal("scripted", response.J.Str("mode"));
        Assert.EndsWith("Je reste avec vous en attendant l’accompagnateur.", response.J.Str("reply"));
    }

    [Fact]
    public async Task Good_reply_is_ai()
    {
        var id = await CreateAs(_nadia);
        _factory.Chat.Answer = _ => "Restez calme. Parlez-lui doucement.";

        var reply = (await Post(_nadia, id, ("assistant", GreetingNotified), ("user", "Il tape dans les murs"))).EnsureOk().J;

        Assert.Equal("ai", reply.Str("mode"));
        Assert.Equal("Restez calme. Parlez-lui doucement.", reply.Str("reply"));
    }

    [Fact]
    public async Task Long_reply_is_cut_to_three_sentences()
    {
        var id = await CreateAs(_nadia);
        _factory.Chat.Answer = _ => "Une. Deux ! Trois ? Quatre. Cinq.";

        var reply = (await Post(_nadia, id, ("user", "Il tape dans les murs"))).EnsureOk().J;

        Assert.Equal("ai", reply.Str("mode"));
        Assert.Equal("Une. Deux ! Trois ?", reply.Str("reply"));
    }

    [Fact]
    public async Task Karim_prompt_has_only_his_brief()
    {
        var brief = (await _karim.GetApiAsync("/children/J067/brief")).EnsureOk().J;
        var signs = brief["items"].Items().Single(i => i.Str("key") == "signs").Str("text")!;
        var id = await CreateAs(_karim);
        _factory.Chat.Answer = _ => "Je suis là.";

        (await Post(_karim, id, ("user", "Il s’agite dans le bus"))).EnsureOk();

        var system = _factory.Chat.Asked.Last(a => a.User == "Il s’agite dans le bus").System;
        Assert.Contains(signs, system);
        Assert.Contains("Les premiers signes", system);
        Assert.DoesNotContain("met en difficulté", system);
    }

    [Fact]
    public async Task Create_primes_the_model_with_the_requester_prompt()
    {
        var brief = (await _karim.GetApiAsync("/children/J067/brief")).EnsureOk().J;
        var signs = brief["items"].Items().Single(i => i.Str("key") == "signs").Str("text")!;
        var before = _factory.Chat.Asked.Count;

        await CreateAs(_karim);

        for (var i = 0; i < 50 && !_factory.Chat.Asked.Skip(before).Any(a => a.System.Contains(signs)); i++)
            await Task.Delay(20);
        Assert.Contains(_factory.Chat.Asked.Skip(before), a => a.System.Contains(signs) && !a.System.Contains("met en difficulté"));
    }

    [Fact]
    public async Task Only_requester_can_talk()
    {
        var id = await CreateAs(_nadia);

        Assert.Equal(HttpStatusCode.Forbidden, (await Post(_valerie, id, ("user", "Bonjour"))).Status);
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(_nadia, id, ("user", "Bonjour"), ("assistant", "Oui ?"))).Status);
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(_nadia, id, ("user", new string('a', 1001)))).Status);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await Post(_nadia, id, Enumerable.Range(0, 31).Select(_ => ("user", "a")).ToArray())).Status);
        Assert.Equal(HttpStatusCode.NotFound, (await Post(_nadia, 999999, ("user", "Bonjour"))).Status);
    }

    [Fact]
    public async Task Closed_request_is_409()
    {
        var id = await CreateAs(_nadia);
        (await _nadia.PostApiAsync($"/help-requests/{id}/close")).EnsureOk();

        Assert.Equal(HttpStatusCode.Conflict, (await Post(_nadia, id, ("user", "Bonjour"))).Status);
    }

    [Fact]
    public async Task Greeting_depends_on_notified()
    {
        var created = (await _nadia.PostApiAsync("/children/J067/help-requests")).EnsureOk().J;
        Assert.True(created.Int("notifiedCount") > 0);
        Assert.Equal(GreetingNotified, created.Str("greeting"));
    }

    [Fact]
    public void Greeting_when_nobody_was_notified()
    {
        Assert.Equal(
            "Je suis l’assistant de Relais, une intelligence artificielle. Je n’ai pu prévenir personne : utilisez le bouton d’appel ou les numéros d’urgence. Que se passe-t-il ?",
            HelpAssistant.GreetingFor(0));
    }
}

/// <summary>Assistant désactivé: jamais d’appel au modèle, réponse scriptée.</summary>
public class HelpAssistantDisabledTests : IClassFixture<DisabledAssistantFactory>
{
    private readonly DisabledAssistantFactory _factory;

    public HelpAssistantDisabledTests(DisabledAssistantFactory factory) => _factory = factory;

    [Fact]
    public async Task Disabled_never_calls_model_and_replies_scripted()
    {
        var nadia = _factory.ClientAs("nadia");
        var id = (await nadia.PostApiAsync("/children/J067/help-requests")).EnsureOk().J.Int("id");

        var reply = (await nadia.PostApiAsync($"/help-requests/{id}/messages",
            new { messages = new[] { new { role = "user", text = "Il tape dans les murs" } } })).EnsureOk().J;

        Assert.Equal("scripted", reply.Str("mode"));
        Assert.EndsWith("Je reste avec vous en attendant l’accompagnateur.", reply.Str("reply"));
        await Task.Delay(100);   // un préchauffage oublié aurait eu le temps de partir
        Assert.Equal(0, _factory.Chat.Calls);
    }
}

/// <summary>Règles pures des garde-fous.</summary>
public class HelpGuardsTests
{
    [Theory]
    [InlineData("Il a pris des coups", true)]
    [InlineData("Il s’est fait mal", true)]
    [InlineData("il se fait mal", true)]
    [InlineData("Il ne RESPIRE plus bien", true)]
    [InlineData("Il est tombé", true)]
    [InlineData("Il pleure beaucoup", false)]
    [InlineData("Il crie et tape dans les murs", false)]
    public void IsDanger_matches_stems_at_word_start(string text, bool expected) =>
        Assert.Equal(expected, HelpGuards.IsDanger(text));

    [Fact]
    public void Avoid_stems_come_from_the_avoid_item()
    {
        var stems = HelpGuards.ActiveAvoidStems("Ne l’obligez pas à s’isoler. Ne le reprenez pas devant les autres.");
        Assert.Equal(new[] { "isol", "oblig", "repren" }, stems.OrderBy(s => s).ToArray());
    }

    [Fact]
    public void Violates_checks_word_starts()
    {
        var stems = HelpGuards.ActiveAvoidStems("Ne criez pas. Ne l’isolez pas.");
        Assert.Contains("cri", stems);
        Assert.True(HelpGuards.Violates("Vous pouvez l’ISOLER un moment.", stems));
        Assert.True(HelpGuards.Violates("Criez fort.", stems));
        Assert.False(HelpGuards.Violates("Vous pouvez écrire ce qui se passe.", stems));
        Assert.False(HelpGuards.Violates("La crise va passer.", stems));
        Assert.False(HelpGuards.Violates("Rien à signaler.", Array.Empty<string>()));
    }

    [Fact]
    public void FirstSentences_keeps_n_sentences()
    {
        Assert.Equal("Un. Deux.", HelpGuards.FirstSentences("Un. Deux. Trois.", 2));
        Assert.Equal("Seule phrase", HelpGuards.FirstSentences("  Seule phrase  "));
        Assert.Equal("A ! B ? C…", HelpGuards.FirstSentences("A !\nB ? C… D.", 3));
    }

    [Fact]
    public async Task Warmup_swallows_model_errors()
    {
        var warmup = new AssistantWarmup(new ThrowingModel(), Options.Create(new AssistantOptions { Enabled = true }));
        await warmup.StartAsync(CancellationToken.None);
        await warmup.ExecuteTask!;
        await warmup.StopAsync(CancellationToken.None);
    }

    private sealed class ThrowingModel : IChatModel
    {
        public Task<string?> ChatAsync(string system, IReadOnlyList<ChatTurn> turns, CancellationToken ct) =>
            throw new HttpRequestException("down");
    }
}
