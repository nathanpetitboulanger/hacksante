using Microsoft.Data.Sqlite;

namespace CareBridgeApi.Tests;

/// <summary>Aide vocale : schéma (téléphones fictifs des personas, tables HelpRequests / PushEndpoints, patch idempotent).</summary>
public class HelpSchemaTests : IClassFixture<RelaisFactory>
{
    private readonly RelaisFactory _factory;

    public HelpSchemaTests(RelaisFactory factory) => _factory = factory;

    [Fact]
    public async Task Personas_have_fictional_phones()
    {
        var personas = (await _factory.ClientAs(null).GetApiAsync("/personas")).EnsureOk().J.Items().ToList();
        string? Phone(string id) => personas.Single(p => p.Str("id") == id).Str("phone");

        Assert.Equal("06 00 00 00 06", Phone("karim"));
        Assert.Equal("06 00 00 00 05", Phone("nadia"));
        Assert.Equal("06 00 00 00 01", Phone("valerie"));
    }

    [Fact]
    public async Task Old_database_gets_the_new_tables()
    {
        var path = RelaisFactory.NewDbPath();
        try
        {
            using (var first = RelaisFactory.On(path, resetOnStart: true, deleteOnDispose: false))
            {
                (await first.ClientAs(null).GetApiAsync("/personas")).EnsureOk();
            }
            SqliteConnection.ClearAllPools();
            using (var raw = new SqliteConnection($"Data Source={path}"))
            {
                raw.Open();
                using var cmd = raw.CreateCommand();
                cmd.CommandText = "DROP TABLE HelpRequests; DROP TABLE PushEndpoints; ALTER TABLE Personas DROP COLUMN Phone;";
                cmd.ExecuteNonQuery();
            }
            SqliteConnection.ClearAllPools();

            using (var second = RelaisFactory.On(path, resetOnStart: false, deleteOnDispose: false))
            {
                var personas = (await second.ClientAs(null).GetApiAsync("/personas")).EnsureOk().J.Items().ToList();
                Assert.Equal("06 00 00 00 05", personas.Single(p => p.Str("id") == "nadia").Str("phone"));
            }
            SqliteConnection.ClearAllPools();

            using var check = new SqliteConnection($"Data Source={path}");
            check.Open();
            using var q = check.CreateCommand();
            q.CommandText = "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('HelpRequests','PushEndpoints')";
            var names = new List<string>();
            using (var r = q.ExecuteReader()) while (r.Read()) names.Add(r.GetString(0));
            Assert.Contains("HelpRequests", names);
            Assert.Contains("PushEndpoints", names);
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            foreach (var f in new[] { path, path + "-wal", path + "-shm" })
                try { File.Delete(f); } catch (IOException) { }
        }
    }
}
