namespace CareBridgeApi.Tests;

/// <summary>
/// Staff roles follow the Excel <c>equipe.genre</c>: Valérie (P10, F) is never « éducateur·rice spécialisé·e »,
/// and reads her own persona label; Olivier (P19, M) is « Moniteur-éducateur » in Pro wording.
/// </summary>
public class StaffRoleTests : IClassFixture<RelaisFactory>
{
    private readonly RelaisFactory _factory;

    public StaffRoleTests(RelaisFactory factory) => _factory = factory;

    [Fact]
    public async Task Valerie_reads_her_own_persona_label_as_referent()
    {
        var profile = (await _factory.ClientAs("valerie").GetApiAsync("/children/J067")).EnsureOk();
        Assert.Equal("Éducatrice spécialisée, référente", profile.J["referent"].Str("roleLabel"));
    }

    [Fact]
    public async Task Responders_are_named_in_their_own_gender()
    {
        var episodes = (await _factory.ClientAs("valerie").GetApiAsync("/children/J067/episodes")).EnsureOk();
        var raw = episodes.Raw;
        Assert.DoesNotContain("·rice", raw);
        Assert.Contains("Moniteur-éducateur", raw);
    }
}
