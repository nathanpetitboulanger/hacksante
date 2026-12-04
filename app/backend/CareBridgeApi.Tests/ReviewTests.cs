using System.Net;
using System.Text.Json.Nodes;

namespace CareBridgeApi.Tests;

/// <summary>P1-4: the referent's « À relire » list, « Valider » and « Corriger » (spec §8.2).</summary>
public class ReviewTests : IClassFixture<RelaisFactory>
{
    private readonly HttpClient _nadia;
    private readonly HttpClient _karim;
    private readonly HttpClient _valerie;

    public ReviewTests(RelaisFactory factory)
    {
        _nadia = factory.ClientAs("nadia");
        _karim = factory.ClientAs("karim");
        _valerie = factory.ClientAs("valerie");
    }

    /// <summary>Nadia saves a Veille journal: the APP episode the referent will read.</summary>
    private async Task<JsonNode> NadiaSavesAVeilleAsync()
    {
        var session = (await _nadia.PostApiAsync("/children/J067/crisis-sessions",
            new { source = "detector", simulate = "benign" })).EnsureOk().J;
        var id = session.Int("id");
        (await _nadia.PostApiAsync($"/crisis-sessions/{id}/ack")).EnsureOk();
        var draft = (await _nadia.PostApiAsync($"/crisis-sessions/{id}/end")).EnsureOk().J["draft"]!;
        return (await _nadia.PostApiAsync($"/crisis-sessions/{id}/journal", draft.DeepClone())).EnsureOk().J;
    }

    private async Task<List<JsonNode>> PendingAsync() =>
        (await _valerie.GetApiAsync("/children/J067/episodes/pending")).EnsureOk().J.Items().ToList();

    [Fact]
    public async Task Seeded_home_episodes_are_already_read()
    {
        var family = (await _valerie.GetApiAsync("/children/J067/episodes?source=FAMILLE")).EnsureOk().J.Items().ToList();
        Assert.Equal(5, family.Count);
        Assert.All(family, e => Assert.Equal("Valérie", e["reviewed"].Str("by")));
        Assert.All(await PendingAsync(), p => Assert.NotEqual("FAMILLE", p["episode"].Str("source")));
    }

    [Fact]
    public async Task Only_the_referent_may_review()
    {
        Assert.Equal(HttpStatusCode.Forbidden, (await _nadia.GetApiAsync("/children/J067/episodes/pending")).Status);
        Assert.Equal(HttpStatusCode.Forbidden, (await _karim.GetApiAsync("/children/J067/episodes/pending")).Status);

        var episode = await NadiaSavesAVeilleAsync();
        var id = episode.Int("id");
        Assert.Equal(HttpStatusCode.Forbidden, (await _nadia.PostApiAsync($"/episodes/{id}/review")).Status);
        Assert.Equal(HttpStatusCode.Forbidden, (await _karim.PostApiAsync($"/episodes/{id}/review")).Status);
        Assert.Equal(HttpStatusCode.NotFound, (await _valerie.PostApiAsync("/episodes/999999/review")).Status);

        // Excel episodes are the file, not something to re-read.
        var excel = (await _valerie.GetApiAsync("/children/J067/episodes?source=EXCEL&take=1")).EnsureOk().J.Items().First();
        Assert.Equal(HttpStatusCode.BadRequest, (await _valerie.PostApiAsync($"/episodes/{excel.Int("id")}/review")).Status);
    }

    [Fact]
    public async Task Validate_takes_a_veille_episode_out_of_the_list()
    {
        var episode = await NadiaSavesAVeilleAsync();
        var id = episode.Int("id");
        Assert.Null(episode["reviewed"]);

        var pending = await PendingAsync();
        var item = Assert.Single(pending, p => p["episode"].Int("id") == id);
        Assert.Equal("Nadia", item.Str("recordedBy"));
        Assert.Equal("veille", item.Str("via"));
        Assert.Equal("DEC_SOIR_COUCHER", item["draft"].Str("triggerCode"));

        var reviewed = (await _valerie.PostApiAsync($"/episodes/{id}/review")).EnsureOk().J;
        Assert.Equal("Valérie", reviewed["reviewed"].Str("by"));
        Assert.False(reviewed["reviewed"]!["corrected"]!.GetValue<bool>());
        Assert.DoesNotContain(await PendingAsync(), p => p["episode"].Int("id") == id);

        // Histoire (any persona) carries « Relu par Valérie ».
        var history = (await _nadia.GetApiAsync("/children/J067/episodes?source=APP")).EnsureOk().J.Items();
        Assert.Equal("Valérie", history.First(e => e.Int("id") == id)["reviewed"].Str("by"));
    }

    [Fact]
    public async Task Correct_persists_the_new_chips()
    {
        var episode = await NadiaSavesAVeilleAsync();
        var id = episode.Int("id");
        var draft = (await PendingAsync()).First(p => p["episode"].Int("id") == id)["draft"]!.DeepClone();

        draft["triggerCode"] = "DEC_CHANGEMENT_REFERENT";
        draft["minutes"] = 12;
        draft["placeLabel"] = "Dans la voiture";
        var reviewed = (await _valerie.PostApiAsync($"/episodes/{id}/review", new JsonObject { ["draft"] = draft })).EnsureOk().J;
        Assert.True(reviewed["reviewed"]!["corrected"]!.GetValue<bool>());
        Assert.Equal("DEC_CHANGEMENT_REFERENT", reviewed["trigger"].Str("code"));
        Assert.Equal(12, reviewed.Int("minutes"));
        Assert.Contains("dans la voiture", reviewed.Str("summary"));
        Assert.DoesNotContain("au dans", reviewed.Str("summary"));

        var stored = (await _valerie.GetApiAsync("/children/J067/episodes?source=APP")).EnsureOk().J.Items()
            .First(e => e.Int("id") == id);
        Assert.Equal("DEC_CHANGEMENT_REFERENT", stored["trigger"].Str("code"));
        Assert.Equal(12, stored.Int("minutes"));

        // An impossible outcome is refused with a French message.
        var bad = draft.DeepClone();
        bad["outcome"] = "N_IMPORTE_QUOI";
        Assert.Equal(HttpStatusCode.BadRequest,
            (await _valerie.PostApiAsync($"/episodes/{id}/review", new JsonObject { ["draft"] = bad })).Status);
    }
}
