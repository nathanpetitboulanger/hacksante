namespace CareBridgeApi.Tests;

/// <summary>B2: Axel's insights, his day of 30 June 2026 and the « 5 choses à savoir » brief (spec §4.2, §4.5, §4.7).</summary>
public class AxelUnderstandingTests : IClassFixture<RelaisFactory>
{
    private readonly HttpClient _nadia;

    public AxelUnderstandingTests(RelaisFactory factory) => _nadia = factory.ClientAs("nadia");

    [Fact]
    public async Task Insights_from_the_Excel_match_the_workbook()
    {
        var j = (await _nadia.GetApiAsync("/children/J067/insights?source=EXCEL")).EnsureOk().J;

        Assert.Equal(22, j["kpis"].Int("episodes"));
        Assert.Equal(12, j["kpis"].Int("calmedBefore"));

        var top = j["byTrigger"].Items().First();
        Assert.Equal("DEC_CHANGEMENT_REFERENT", top.Str("code"));
        Assert.Equal(7, top.Int("count"));
        Assert.False(top["inFile"]!.GetValue<bool>(), "the top trigger is not written in Axel's file");

        var byPlace = j["byPlace"].Items().ToDictionary(p => p.Str("code")!, p => p.Int("count"));
        Assert.Equal(7, byPlace["L04"]);
        Assert.Equal(7, byPlace["L01"]);

        Assert.Contains(j["strategies"].Items(), s =>
            s.Str("code") == "STR_ANTICIPATION_VISUELLE" && s.Int("tried") == 3 && s.Int("helped") == 3);
    }

    [Fact]
    public async Task Insights_all_sources_add_the_family_episodes()
    {
        var j = (await _nadia.GetApiAsync("/children/J067/insights")).EnsureOk().J;
        Assert.Equal(27, j["kpis"].Int("episodes"));
    }

    [Fact]
    public async Task Day_of_30_June_shows_the_midday_tension()
    {
        var j = (await _nadia.GetApiAsync("/children/J067/day?date=2026-06-30")).EnsureOk().J;
        var slots = j["slots"].Items().ToList();

        Assert.Equal(9, slots.Count);
        var s4 = slots.Single(s => s.Str("slot") == "S4");
        Assert.Equal("tension", s4.Str("level"));
        Assert.Equal(new[] { "12:13" }, s4["episodes"].Items().Select(e => e.Str("time")).ToArray());
        Assert.All(slots.Where(s => s.Str("slot") is "S3" or "S5"), s => Assert.Equal("watch", s.Str("level")));
        Assert.False(string.IsNullOrWhiteSpace(j["tip"].Str("text")));
    }

    [Fact]
    public async Task Brief_has_the_five_things_to_know()
    {
        var j = (await _nadia.GetApiAsync("/children/J067/brief")).EnsureOk().J;
        var items = j["items"].Items().ToList();

        Assert.Equal(new[] { "triggers", "signs", "helps", "avoid", "now" }, items.Select(i => i.Str("key")).ToArray());
        Assert.True(items[0]["isNew"]?.GetValue<bool>() == true, "item 1 (absent adult) is new information");
        Assert.Contains("adulte habituel est absent ou remplacé (7 épisodes)", items[0].Str("text"));
        Assert.Equal("Lui montrer la suite du programme (5 fois sur 5). Prendre de la distance (3 sur 3).", items[2].Str("text"));
        Assert.Contains("12 h 13, apaisé en 3 minutes", items[4].Str("text"));
        Assert.Equal("« Je le connais pas, lui. »", j.Str("inTheirWords"));
        Assert.True(j["whoToCall"].Items().Count() >= 2);
    }

    [Fact]
    public async Task Episodes_list_the_Excel_and_family_ones_newest_first()
    {
        var episodes = (await _nadia.GetApiAsync("/children/J067/episodes")).EnsureOk().J.Items().ToList();

        Assert.Equal(27, episodes.Count);
        Assert.Equal(22, episodes.Count(e => e.Str("source") == "EXCEL"));
        Assert.Equal(5, episodes.Count(e => e.Str("source") == "FAMILLE"));
        var keys = episodes.Select(e => e.Str("date") + " " + e.Str("time")).ToList();
        Assert.Equal(keys.OrderByDescending(k => k, StringComparer.Ordinal), keys);
    }
}
