using System.Net;

namespace CareBridgeApi.Tests;

/// <summary>"L'équipe" (spec §8.2 P2-1): the §1.2 pitch numbers, computed live, referent only.</summary>
public class TeamInsightsTests : IClassFixture<RelaisFactory>
{
    private readonly RelaisFactory _factory;

    public TeamInsightsTests(RelaisFactory factory) => _factory = factory;

    [Fact]
    public async Task Valerie_gets_the_establishment_numbers_of_the_spec()
    {
        var r = (await _factory.ClientAs("valerie").GetApiAsync("/team/insights")).EnsureOk();
        var j = r.J;

        Assert.Equal(416, j["scope"].Int("episodes"));
        Assert.Equal(59, j["knowsChild"]!["risk"].Int("count"));
        Assert.Equal(116, j["knowsChild"]!["risk"].Int("of"));
        Assert.Equal(89, j["knowsChild"]!["baseline"].Int("count"));
        Assert.Equal(300, j["knowsChild"]!["baseline"].Int("of"));
        Assert.Equal(170, j["newTriggers"].Int("count"));
        Assert.Equal(299, j["newTriggers"].Int("of"));
        Assert.Equal(145, j["familyInformed"].Int("count"));
        Assert.Equal(302, j["earlySigns"].Int("count"));
        Assert.Equal(9, j["medianMinutesCalmed"]!.GetValue<double>());
        Assert.Equal(35, j["medianMinutesBrokeOut"]!.GetValue<double>());
        Assert.Equal(36, j["staffing"]!["risk"].Int("count"));
        Assert.Equal(81, j["staffing"]!["risk"].Int("of"));

        var best = j["bestStrategies"].Items().First();
        Assert.Equal("STR_ANTICIPATION_VISUELLE", best.Str("code"));
        Assert.Equal(22, best.Int("helped"));
        Assert.Equal(25, best.Int("tried"));
        Assert.Equal("STR_TOUCHER", j["avoidStrategies"].Items().First().Str("code"));

        var children = j["children"].Items().ToList();
        Assert.Equal(7, children.Count);
        var axel = children.Single(c => c.Str("id") == "J067");
        Assert.Contains(axel["newTriggers"].Items(), t => t.Str("code") == "DEC_CHANGEMENT_REFERENT");
    }

    [Theory]
    [InlineData("nadia")]
    [InlineData("karim")]
    public async Task Other_personas_are_refused(string persona)
    {
        var r = await _factory.ClientAs(persona).GetApiAsync("/team/insights");
        Assert.Equal(HttpStatusCode.Forbidden, r.Status);
    }
}
