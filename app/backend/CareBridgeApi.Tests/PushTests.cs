using System.Net;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using CareBridgeApi.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace CareBridgeApi.Tests;

/// <summary>Web Push: clé publique, abonnements, nettoyage des abonnements expirés.</summary>
public class PushTests : IClassFixture<HelpFactory>
{
    private readonly HelpFactory _factory;
    private readonly HttpClient _nadia, _karim, _valerie;

    public PushTests(HelpFactory factory)
    {
        _factory = factory;
        _nadia = factory.ClientAs("nadia");
        _karim = factory.ClientAs("karim");
        _valerie = factory.ClientAs("valerie");
    }

    private static object Sub(string endpoint) => new { endpoint, keys = new { p256dh = "p", auth = "a" } };

    private List<PushEndpoint> Rows(string endpoint)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CareBridgeDbContext>();
        return db.PushEndpoints.AsNoTracking().Where(e => e.Endpoint == endpoint).ToList();
    }

    [Fact]
    public async Task Public_key_is_stable()
    {
        var a = (await _nadia.GetApiAsync("/push/public-key")).EnsureOk().J.Str("publicKey");
        var b = (await _karim.GetApiAsync("/push/public-key")).EnsureOk().J.Str("publicKey");
        Assert.False(string.IsNullOrWhiteSpace(a));
        Assert.Equal(a, b);
    }

    [Fact]
    public async Task Subscribe_is_upsert_and_moves_persona()
    {
        var e = $"https://push.example/{Guid.NewGuid():N}";
        Assert.Equal(HttpStatusCode.NoContent, (await _nadia.PostApiAsync("/push/subscriptions", Sub(e))).Status);
        Assert.Equal("nadia", Assert.Single(Rows(e)).PersonaId);
        Assert.Equal(HttpStatusCode.NoContent, (await _valerie.PostApiAsync("/push/subscriptions", Sub(e))).Status);
        Assert.Equal("valerie", Assert.Single(Rows(e)).PersonaId);
    }

    [Fact]
    public async Task Subscribe_rejects_incomplete_body()
    {
        var r = await _nadia.PostApiAsync("/push/subscriptions", new { endpoint = "", keys = new { p256dh = "p", auth = "a" } });
        Assert.Equal(HttpStatusCode.BadRequest, r.Status);
    }

    [Fact]
    public async Task Remove_deletes()
    {
        var e = $"https://push.example/{Guid.NewGuid():N}";
        await _nadia.PostApiAsync("/push/subscriptions", Sub(e));
        Assert.Equal(HttpStatusCode.NoContent, (await _nadia.PostApiAsync("/push/subscriptions/remove", new { endpoint = e })).Status);
        Assert.Empty(Rows(e));
    }

    [Fact]
    public async Task Gone_endpoint_is_cleaned_and_others_still_sent()
    {
        var e1 = $"https://push.example/gone/{Guid.NewGuid():N}";
        var e2 = $"https://push.example/ok/{Guid.NewGuid():N}";
        await _karim.PostApiAsync("/push/subscriptions", Sub(e1));
        await _valerie.PostApiAsync("/push/subscriptions", Sub(e2));
        var before = _factory.Push.Sent.Count;
        _factory.Push.Next = ep => ep.Endpoint == e1 ? PushResult.Gone : PushResult.Sent;
        try
        {
            (await _nadia.PostApiAsync("/children/J067/help-requests")).EnsureOk();
        }
        finally { _factory.Push.Next = _ => PushResult.Sent; }

        Assert.Empty(Rows(e1));
        Assert.Single(Rows(e2));
        Assert.True(_factory.Push.Sent.Count - before >= 2);
    }

    [Theory]
    [InlineData("http://push.example/abc")]
    [InlineData("/relative/path")]
    [InlineData("pas une adresse")]
    public async Task Subscribe_rejects_non_https_endpoint(string endpoint)
    {
        var r = await _nadia.PostApiAsync("/push/subscriptions", Sub(endpoint));
        Assert.Equal(HttpStatusCode.BadRequest, r.Status);
        Assert.Empty(Rows(endpoint));
    }

    [Fact]
    public async Task Subscribe_rejects_oversized_keys()
    {
        var e = $"https://push.example/{Guid.NewGuid():N}";
        var r = await _nadia.PostApiAsync("/push/subscriptions",
            new { endpoint = e, keys = new { p256dh = new string('p', 201), auth = "a" } });
        Assert.Equal(HttpStatusCode.BadRequest, r.Status);
        Assert.Empty(Rows(e));
    }

    [Fact]
    public async Task Vapid_file_is_private()
    {
        if (OperatingSystem.IsWindows()) return;
        (await _nadia.GetApiAsync("/push/public-key")).EnsureOk();
        var path = Path.Combine(Path.GetDirectoryName(_factory.DbPath)!, "vapid.json");
        Assert.True(File.Exists(path));
        Assert.Equal(UnixFileMode.UserRead | UnixFileMode.UserWrite, File.GetUnixFileMode(path));
    }
}
