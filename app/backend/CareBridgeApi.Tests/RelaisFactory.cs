using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;

namespace CareBridgeApi.Tests;

/// <summary>
/// In-process Relais API on its own temporary SQLite file, freshly seeded (<c>Seed:ResetOnStart=true</c>).
/// One instance per test class (<see cref="IClassFixture{TFixture}"/>), so classes can run in parallel
/// and a class that writes (crisis, forum) never changes what another class reads.
/// </summary>
/// <remarks>
/// <c>Program</c> is generated from top-level statements and is internal; any public type of the API
/// assembly works as the entry-point marker, so <see cref="PersonaContext"/> is used.
/// </remarks>
public class RelaisFactory : WebApplicationFactory<PersonaContext>
{
    public string DbPath { get; }
    public bool ResetOnStart { get; }

    /// <summary>Delete the database file when the host is disposed (default true).</summary>
    public bool DeleteOnDispose { get; private init; } = true;

    /// <summary>Fresh database (the class-fixture constructor: xUnit wants a single public one).</summary>
    public RelaisFactory() : this(NewDbPath(), resetOnStart: true, deleteOnDispose: true) { }

    private RelaisFactory(string dbPath, bool resetOnStart, bool deleteOnDispose)
    {
        DbPath = dbPath;
        ResetOnStart = resetOnStart;
        DeleteOnDispose = deleteOnDispose;
    }

    /// <summary>A host on a given database file (to restart on the same database).</summary>
    public static RelaisFactory On(string dbPath, bool resetOnStart, bool deleteOnDispose = true) =>
        new(dbPath, resetOnStart, deleteOnDispose);

    public static string NewDbPath() =>
        Path.Combine(Path.GetTempPath(), "relais-tests", $"relais-{Guid.NewGuid():N}.db");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:DefaultConnection", $"Data Source={DbPath}");
        builder.UseSetting("Seed:ResetOnStart", ResetOnStart ? "true" : "false");
        builder.UseSetting("Demo:Now", "2026-06-30T18:30:00");
    }

    /// <summary>HTTP client that sends <c>X-Persona</c> (none when <paramref name="persona"/> is null).</summary>
    public HttpClient ClientAs(string? persona)
    {
        var client = CreateClient();
        if (persona is not null) client.DefaultRequestHeaders.Add(PersonaContext.HeaderName, persona);
        return client;
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (!disposing) return;
        SqliteConnection.ClearAllPools();
        if (!DeleteOnDispose) return;
        foreach (var file in new[] { DbPath, DbPath + "-wal", DbPath + "-shm" })
        {
            try { File.Delete(file); } catch (IOException) { /* best effort */ }
        }
    }
}

/// <summary>A response: status, raw body and parsed JSON (null when the body is empty or not JSON).</summary>
public sealed record ApiResponse(HttpStatusCode Status, string Raw, JsonNode? Json)
{
    public JsonNode J => Json ?? throw new Xunit.Sdk.XunitException($"Expected a JSON body, got HTTP {(int)Status}: {Raw}");

    public ApiResponse EnsureOk()
    {
        if (Status != HttpStatusCode.OK)
            throw new Xunit.Sdk.XunitException($"Expected HTTP 200, got {(int)Status}: {Raw}");
        return this;
    }
}

public static class HttpClientExtensions
{
    public static async Task<ApiResponse> GetApiAsync(this HttpClient client, string path) =>
        await ReadAsync(await client.GetAsync("/api" + path));

    public static async Task<ApiResponse> PostApiAsync(this HttpClient client, string path, object? body = null)
    {
        HttpContent content = body is null
            ? new StringContent("", Encoding.UTF8, "application/json")
            : JsonContent.Create(body);
        return await ReadAsync(await client.PostAsync("/api" + path, content));
    }

    /// <summary>POST a JSON node as-is (e.g. a draft returned by a previous call).</summary>
    public static async Task<ApiResponse> PostApiAsync(this HttpClient client, string path, JsonNode body) =>
        await ReadAsync(await client.PostAsync("/api" + path,
            new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json")));

    private static async Task<ApiResponse> ReadAsync(HttpResponseMessage response)
    {
        var raw = await response.Content.ReadAsStringAsync();
        JsonNode? json = null;
        if (raw.Length > 0)
        {
            try { json = JsonNode.Parse(raw); } catch (JsonException) { /* not JSON */ }
        }
        return new ApiResponse(response.StatusCode, raw, json);
    }
}

public static class JsonNodeExtensions
{
    public static IEnumerable<JsonNode> Items(this JsonNode? node) =>
        node is JsonArray array ? array.Where(n => n is not null).Select(n => n!) : Enumerable.Empty<JsonNode>();

    public static string? Str(this JsonNode? node, string key) => node?[key]?.GetValue<string>();

    public static int Int(this JsonNode? node, string key) => node![key]!.GetValue<int>();
}
