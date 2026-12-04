using System.Net;
using System.Text.Json;
using CareBridgeApi.Data;

namespace CareBridgeApi.Tests;

/// <summary>
/// Data minimisation (spec §3.3, §11): the transport audience (Karim, the driver) never receives a
/// diagnosis, the family context, incident narratives or staffing fields, on any child endpoint.
/// Checked on the serialized responses (property names) and on the Excel values themselves.
/// </summary>
public class AudienceFilterTests : IClassFixture<RelaisFactory>
{
    private static readonly string[] RoundChildIds = { "J067", "J043", "J060", "J059" };

    /// <summary>Restricted JSON property names (camelCase contract) for the transport audience.</summary>
    private static readonly string[] RestrictedKeys =
    {
        "diagnoses", "diagnosticHypotheses", "familyContext", "siblings", "aseStatus", "documentedHistory",
        "medication", "externalCare", "functionalNotes", "narrative", "childWords", "pro",
    };

    private static readonly string[] ChildPaths =
    {
        "", "/brief", "/day?date=2026-06-30", "/day", "/insights", "/insights?source=EXCEL", "/episodes",
        "/calendar?month=2026-06", "/guidance?level=1", "/guidance?level=2&signs=PRE_RIRE_NERVEUX",
        "/guidance?level=3", "/map", "/circle", "/feedbacks", "/memory",
    };

    private readonly RelaisFactory _factory;
    private readonly HttpClient _karim;

    public AudienceFilterTests(RelaisFactory factory)
    {
        _factory = factory;
        _karim = factory.ClientAs("karim");
    }

    public static IEnumerable<object[]> RoundChildren() => RoundChildIds.Select(id => new object[] { id });

    [Fact]
    public async Task Karim_sees_exactly_his_round()
    {
        var children = (await _karim.GetApiAsync("/children")).EnsureOk();
        Assert.Equal(RoundChildIds.Order(), children.J.Items().Select(c => c.Str("id")!).Order());
        AssertNoRestrictedKey("/children", children.Raw);
    }

    [Theory]
    [MemberData(nameof(RoundChildren))]
    public async Task No_child_endpoint_leaks_restricted_data_to_the_driver(string childId)
    {
        var secrets = ExcelSecrets(childId);
        Assert.NotEmpty(secrets);

        foreach (var suffix in ChildPaths)
        {
            var path = $"/children/{childId}{suffix}";
            var response = await _karim.GetApiAsync(path);
            // 200 everywhere, so the leak checks below never pass on an empty error body.
            Assert.True(response.Status is HttpStatusCode.OK,
                $"{path} → HTTP {(int)response.Status}: {response.Raw}");

            AssertNoRestrictedKey(path, response.Raw);
            foreach (var secret in secrets)
                Assert.False(response.Raw.Contains(secret, StringComparison.Ordinal),
                    $"{path} contains restricted Excel text: « {secret} »");
        }
    }

    [Fact]
    public async Task Parent_does_get_the_restricted_profile_fields()
    {
        // Guards the test above: the keys really exist for an audience that may see them.
        var raw = (await _factory.ClientAs("nadia").GetApiAsync("/children/J067")).EnsureOk().Raw;
        Assert.Contains("\"familyContext\":", raw);
        Assert.Contains("\"diagnoses\":", raw);
        var episodes = (await _factory.ClientAs("nadia").GetApiAsync("/children/J067/episodes")).EnsureOk().Raw;
        Assert.Contains("\"narrative\":", episodes);
    }

    [Theory]
    [InlineData("/children/J040")]
    [InlineData("/children/J040/brief")]
    [InlineData("/children/J040/episodes")]
    [InlineData("/children/J040/guidance?level=1")]
    [InlineData("/children/J001/insights")]
    [InlineData("/children/J001/map")]
    public async Task Children_outside_the_round_are_forbidden(string path)
    {
        var response = await _karim.GetApiAsync(path);
        Assert.Equal(HttpStatusCode.Forbidden, response.Status);
    }

    [Theory]
    [InlineData("/children")]
    [InlineData("/children/J067")]
    [InlineData("/children/J067/brief")]
    [InlineData("/forum/posts")]
    public async Task Persona_routes_need_the_header(string path)
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.ClientAs(null).GetApiAsync(path)).Status);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.ClientAs("inconnu").GetApiAsync(path)).Status);
    }

    private static void AssertNoRestrictedKey(string path, string raw)
    {
        foreach (var key in RestrictedKeys)
            Assert.False(raw.Contains($"\"{key}\":", StringComparison.Ordinal), $"{path} contains \"{key}\"");
        Assert.False(raw.Contains("effectif", StringComparison.OrdinalIgnoreCase), $"{path} contains staffing fields");
        Assert.False(raw.Contains("fei_remplie", StringComparison.OrdinalIgnoreCase)
                     || raw.Contains("feiRemplie", StringComparison.OrdinalIgnoreCase), $"{path} contains staffing fields");
    }

    /// <summary>The child's restricted Excel texts (file and incident narratives), straight from the seed JSON.</summary>
    private static List<string> ExcelSecrets(string childId)
    {
        var secrets = new List<string>();
        using (var jeunes = JsonDocument.Parse(File.ReadAllText(SeedFiles.Excel("jeunes.json"))))
        {
            var row = jeunes.RootElement.EnumerateArray().Single(r => r.GetProperty("id_jeune").GetString() == childId);
            foreach (var field in new[] { "contexte_familial", "diagnostics_poses", "hypotheses_diagnostiques",
                                          "antecedents_documentes", "diagnostic_fonctionnel" })
            {
                var value = row.GetProperty(field);
                if (value.ValueKind != JsonValueKind.String) continue;
                secrets.AddRange(value.GetString()!.Split(';', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
                    .Where(s => s.Length >= 20));
            }
        }
        using (var incidents = JsonDocument.Parse(File.ReadAllText(SeedFiles.Excel("incidents.json"))))
        {
            secrets.AddRange(incidents.RootElement.EnumerateArray()
                .Where(i => i.GetProperty("id_jeune").GetString() == childId)
                .Select(i => i.GetProperty("recit_libre"))
                .Where(v => v.ValueKind == JsonValueKind.String)
                .Select(v => v.GetString()!)
                .Where(s => s.Length >= 20));
        }
        return secrets;
    }
}
