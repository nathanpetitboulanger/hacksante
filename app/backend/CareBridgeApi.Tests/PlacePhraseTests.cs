using CareBridgeApi.Services;

namespace CareBridgeApi.Tests;

/// <summary>Place wording of home / app episodes: « un moment de tension à la maison », never « … tension maison ».</summary>
public class PlacePhraseTests : IClassFixture<RelaisFactory>
{
    private readonly HttpClient _nadia;

    public PlacePhraseTests(RelaisFactory factory) => _nadia = factory.ClientAs("nadia");

    [Theory]
    [InlineData("Maison", "à la maison")]
    [InlineData("maison", "à la maison")]
    [InlineData("À la maison", "à la maison")]
    [InlineData("Dans la voiture", "dans la voiture")]
    [InlineData("Dans le taxi ou le minibus", "dans le taxi ou le minibus")]
    [InlineData("Dehors", "dehors")]
    [InlineData("Chez Mamie Jo", "chez Mamie Jo")]
    [InlineData("Supermarché", "au supermarché")]
    [InlineData("Arrêt du taxi", "à l’arrêt du taxi")]
    [InlineData("Voiture", "dans la voiture")]
    [InlineData("Le parc", "au parc")]
    [InlineData("", "")]
    [InlineData(null, "")]
    public void Journal_place_values_read_as_a_place_phrase(string? label, string expected) =>
        Assert.Equal(expected, Fr.PlacePhrase(label));

    [Fact]
    public async Task A_home_episode_noted_with_Relais_says_a_la_maison()
    {
        var session = (await _nadia.PostApiAsync("/children/J067/crisis-sessions",
            new { source = "detector", simulate = "benign" })).EnsureOk().J;
        var id = session.Int("id");
        (await _nadia.PostApiAsync($"/crisis-sessions/{id}/ack")).EnsureOk();
        var draft = (await _nadia.PostApiAsync($"/crisis-sessions/{id}/end")).EnsureOk().J["draft"]!.DeepClone();
        draft["placeLabel"] = "Maison";

        var episode = (await _nadia.PostApiAsync($"/crisis-sessions/{id}/journal", draft)).EnsureOk().J;

        Assert.Equal("À la maison", episode["place"].Str("label"));
        Assert.Equal("house", episode["place"].Str("icon"));
        var summary = episode.Str("summary")!;
        Assert.Contains("à la maison :", summary);
        Assert.DoesNotContain(" maison :", summary.Replace("à la maison :", ""));
    }
}
