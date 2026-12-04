using System.Net;
using System.Net.Http.Json;

namespace CareBridgeApi.Tests;

/// <summary>P1-3: after a located crisis journal, « 4 épisodes ici. En faire un lieu difficile ? » (spec §4.3).</summary>
public class ZoneProposalTests : IClassFixture<RelaisFactory>
{
    private readonly HttpClient _nadia;

    public ZoneProposalTests(RelaisFactory factory) => _nadia = factory.ClientAs("nadia");

    private async Task SetLocationConsent(bool location)
    {
        var response = await _nadia.PutAsJsonAsync("/api/me/settings", new
        {
            trainingLevel = "novice",
            consents = new { audio = true, location, shareCircle = true, imageRights = true },
        });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private async Task<(System.Text.Json.Nodes.JsonNode Draft, System.Text.Json.Nodes.JsonNode Episode)> VeilleJournal()
    {
        var id = (await _nadia.PostApiAsync("/children/J067/crisis-sessions", new { source = "detector", simulate = "benign" }))
            .EnsureOk().J.Int("id");
        (await _nadia.PostApiAsync($"/crisis-sessions/{id}/ack")).EnsureOk();
        var draft = (await _nadia.PostApiAsync($"/crisis-sessions/{id}/end")).EnsureOk().J["draft"]!;
        var episode = (await _nadia.PostApiAsync($"/crisis-sessions/{id}/journal", draft.DeepClone())).EnsureOk().J;
        return (draft, episode);
    }

    [Fact]
    public async Task Located_veille_journal_proposes_a_difficult_place_that_can_be_accepted_and_deleted()
    {
        // Without the location consent: no position, nothing to propose.
        await SetLocationConsent(false);
        var (unlocated, _) = await VeilleJournal();
        Assert.Null(unlocated["lat"]);
        Assert.Equal(HttpStatusCode.NoContent, (await _nadia.GetApiAsync("/children/J067/zones/proposal")).Status);

        // With it: the simulated phone position, near the 3 home episodes, outside every zone.
        await SetLocationConsent(true);
        var (draft, episode) = await VeilleJournal();
        var lat = draft["lat"]!.GetValue<double>();
        var lng = draft["lng"]!.GetValue<double>();
        var at = $"lat={lat.ToString(System.Globalization.CultureInfo.InvariantCulture)}&lng={lng.ToString(System.Globalization.CultureInfo.InvariantCulture)}";

        var proposal = (await _nadia.GetApiAsync($"/children/J067/zones/proposal?{at}")).EnsureOk().J;
        Assert.Equal(4, proposal.Int("episodes")); // 3 home episodes + this one; the taxi stop one is in its own zone
        Assert.Equal("Maison, le soir", proposal.Str("label"));
        Assert.Equal(episode.Int("id"), proposal.Int("episodeId"));
        Assert.Contains("coucher", proposal.Str("note"));
        var radius = proposal["radiusM"]!.GetValue<double>();
        Assert.InRange(radius, 25, 60);

        // Nos lieux asks without a point: same proposal, around the latest located app episode.
        var fromMap = (await _nadia.GetApiAsync("/children/J067/zones/proposal")).EnsureOk().J;
        Assert.Equal(episode.Int("id"), fromMap.Int("episodeId"));

        // Oui → an automatic zone; nothing left to propose there.
        var zone = (await _nadia.PostApiAsync("/children/J067/zones", new
        {
            label = proposal.Str("label"), kind = "stress", lat, lng, radiusM = radius, note = proposal.Str("note"), source = "auto",
        })).EnsureOk().J;
        Assert.Equal("auto", zone.Str("source"));
        Assert.Equal(HttpStatusCode.NoContent, (await _nadia.GetApiAsync($"/children/J067/zones/proposal?{at}")).Status);
        var zones = (await _nadia.GetApiAsync("/children/J067/map")).EnsureOk().J["geo"]!["zones"].Items().ToList();
        Assert.Contains(zones, z => z.Int("id") == zone.Int("id") && z.Str("source") == "auto" && z.Str("kind") == "stress");

        // The user can delete it; seeded zones stay protected.
        Assert.Equal(HttpStatusCode.NoContent, (await _nadia.DeleteAsync($"/api/zones/{zone.Int("id")}")).StatusCode);
        var seeded = zones.First(z => z.Str("source") == "seed").Int("id");
        Assert.Equal(HttpStatusCode.Conflict, (await _nadia.DeleteAsync($"/api/zones/{seeded}")).StatusCode);
    }

    [Fact]
    public async Task A_point_inside_a_zone_or_far_from_episodes_gets_no_proposal()
    {
        // Inside the calm garden (Z1).
        Assert.Equal(HttpStatusCode.NoContent,
            (await _nadia.GetApiAsync("/children/J067/zones/proposal?lat=43.0143&lng=0.8024")).Status);
        // Far from every located episode.
        Assert.Equal(HttpStatusCode.NoContent,
            (await _nadia.GetApiAsync("/children/J067/zones/proposal?lat=43.03&lng=0.83")).Status);
    }
}
