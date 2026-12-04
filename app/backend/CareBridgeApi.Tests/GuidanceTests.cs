namespace CareBridgeApi.Tests;

/// <summary>B3: « Ça monte » guidance ranking and safety (spec §4.6).</summary>
public class GuidanceTests : IClassFixture<RelaisFactory>
{
    private readonly HttpClient _nadia;

    public GuidanceTests(RelaisFactory factory) => _nadia = factory.ClientAs("nadia");

    [Fact]
    public async Task Level_1_ranks_Axel_best_strategy_first_and_lists_what_to_avoid()
    {
        var response = (await _nadia.GetApiAsync("/children/J067/guidance?level=1&signs=PRE_MUTISME_REPLI")).EnsureOk();
        var j = response.J;
        var steps = j["steps"].Items().ToList();
        var avoid = j["avoid"].Items().ToList();

        Assert.Equal("STR_ANTICIPATION_VISUELLE", steps[0].Str("code"));
        Assert.Contains("5 fois sur 5", steps[0].Str("why"));
        Assert.Contains(avoid, a => a.Str("code") == "STR_ISOLEMENT_FORCE");
        Assert.Empty(steps.Select(s => s.Str("code")).Intersect(avoid.Select(a => a.Str("code"))));
        Assert.False(string.IsNullOrWhiteSpace(j.Str("selfHarmNote")));
        Assert.DoesNotContain(j["whoToCall"].Items(), c => c.Str("name") == "Nadia");
    }

    [Theory]
    [InlineData("/children/J067/guidance?level=1&signs=PRE_MUTISME_REPLI")]
    [InlineData("/children/J067/guidance?level=2&signs=PRE_RIRE_NERVEUX")]
    [InlineData("/children/J067/guidance?level=3")]
    [InlineData("/guidance/generic?ageBand=6-10&level=1")]
    [InlineData("/guidance/generic?ageBand=11-14&level=3")]
    public async Task No_physical_restraint_nor_medication_anywhere(string path)
    {
        var raw = (await _nadia.GetApiAsync(path)).EnsureOk().Raw;
        Assert.DoesNotContain("CON_CONTENANCE_PHYSIQUE_BREF", raw);
        Assert.DoesNotContain("CON_MEDICAMENT_SI_BESOIN", raw);
    }

    [Fact]
    public async Task Level_3_has_a_plan_B_and_the_emergency_numbers()
    {
        var j = (await _nadia.GetApiAsync("/children/J067/guidance?level=3")).EnsureOk().J;

        var planB = j["planB"].Items().ToList();
        Assert.True(planB.Count >= 4, $"planB has {planB.Count} steps");
        Assert.All(planB, p => Assert.StartsWith("CON_", p.Str("code")));
        Assert.Equal(new[] { "15", "17", "112" }, j["emergency"].Items().Select(e => e.Str("number")).ToArray());
    }

    [Fact]
    public async Task Generic_guidance_shows_establishment_evidence()
    {
        var j = (await _nadia.GetApiAsync("/guidance/generic?ageBand=6-10&level=1")).EnsureOk().J;
        Assert.True(j["steps"].Items().Count(s => s["evidence"]?["globalRate"] is not null) >= 3);
    }
}
