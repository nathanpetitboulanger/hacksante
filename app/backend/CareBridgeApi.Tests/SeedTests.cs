using System.Text.Json.Nodes;
using CareBridgeApi.Data;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace CareBridgeApi.Tests;

/// <summary>B1: seed counts (spec §8.2 B1, §11) and idempotence.</summary>
public class SeedTests : IClassFixture<RelaisFactory>
{
    private readonly RelaisFactory _factory;

    public SeedTests(RelaisFactory factory) => _factory = factory;

    [Fact]
    public async Task Health_reports_the_seeded_counts()
    {
        var health = (await _factory.ClientAs(null).GetApiAsync("/health")).EnsureOk().J;

        Assert.Equal("ok", health.Str("status"));
        var counts = health["counts"];
        Assert.Equal(78, counts.Int("children"));
        Assert.Equal(421, counts.Int("incidents")); // 416 Excel + 5 family (G4)
        Assert.Equal(472, counts.Int("events"));
        Assert.Equal(51, counts.Int("staff"));
        Assert.Equal(13, counts.Int("places"));
        Assert.Equal(5, counts.Int("units"));
        Assert.Equal(166, counts.Int("rhythm"));
        Assert.Equal(217, counts.Int("calendarDays"));
        Assert.Equal(88, counts.Int("codes"));
        Assert.True(counts.Int("forumPosts") >= 30, $"forumPosts = {counts.Int("forumPosts")}");
    }

    [Fact]
    public async Task Colleague_detail_route_serves_Axel_from_the_Excel()
    {
        var detail = (await _factory.ClientAs(null).GetApiAsync("/childprofiles/J067/detail")).EnsureOk().J;

        Assert.Equal("Axel", detail.Str("firstName"));
        Assert.Equal(27, detail["incidents"].Items().Count());
        Assert.NotEmpty(detail["rankedInterventions"].Items());
    }

    [Fact]
    public async Task No_invented_children_from_the_colleague_code()
    {
        var raw = (await _factory.ClientAs("valerie").GetApiAsync("/children")).EnsureOk().Raw;
        Assert.DoesNotContain("Lucas", raw);
        Assert.DoesNotContain("Emma", raw);
    }
}

/// <summary>A second start on the same database does not seed again nor duplicate rows.</summary>
public class SeedIdempotenceTests
{
    [Fact]
    public async Task Restarting_on_a_seeded_database_keeps_the_counts()
    {
        var dbPath = RelaisFactory.NewDbPath();
        JsonNode first;
        using (var fresh = RelaisFactory.On(dbPath, resetOnStart: true, deleteOnDispose: false))
        {
            // A user-made row marks this database: it must survive the restart (no reseed, no reset).
            (await fresh.ClientAs("nadia").PostApiAsync("/forum/posts", new
            {
                topic = "soir",
                title = "Le coucher après une journée difficile",
                body = "Quand la journée a été dure, le coucher devient compliqué. Des idées ?",
            })).EnsureOk();
            first = (await fresh.ClientAs(null).GetApiAsync("/health")).EnsureOk().J["counts"]!;
        }
        Assert.True(File.Exists(dbPath), "the first host should have created its database file");

        using var restarted = RelaisFactory.On(dbPath, resetOnStart: false);
        var second = (await restarted.ClientAs(null).GetApiAsync("/health")).EnsureOk().J["counts"]!;
        Assert.Equal(first.ToJsonString(), second.ToJsonString());
        Assert.Equal(78, second.Int("children"));

        // Calling the seeder again on a seeded database is a no-op.
        using (var scope = restarted.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<CareBridgeDbContext>();
            DbSeeder.SeedIfEmpty(db, NullLogger.Instance);
        }
        var third = (await restarted.ClientAs(null).GetApiAsync("/health")).EnsureOk().J["counts"]!;
        Assert.Equal(first.ToJsonString(), third.ToJsonString());
    }
}
