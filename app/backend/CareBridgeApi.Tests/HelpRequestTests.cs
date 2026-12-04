using System.Net;
using System.Text.Json.Nodes;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using CareBridgeApi.Services;
using Microsoft.Extensions.DependencyInjection;

namespace CareBridgeApi.Tests;

/// <summary>« Je veux de l’aide »: création, destinataires, vu, fermeture, entrantes.</summary>
public class HelpRequestTests : IClassFixture<HelpFactory>
{
    private readonly HelpFactory _factory;
    private readonly HttpClient _nadia, _karim, _valerie;

    public HelpRequestTests(HelpFactory factory)
    {
        _factory = factory;
        _nadia = factory.ClientAs("nadia");
        _karim = factory.ClientAs("karim");
        _valerie = factory.ClientAs("valerie");
    }

    private void SeedEndpoint(string personaId)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CareBridgeDbContext>();
        db.PushEndpoints.Add(new PushEndpoint
        {
            PersonaId = personaId, Endpoint = $"https://push.example/{personaId}/{Guid.NewGuid():N}",
            P256dh = "p", Auth = "a", CreatedAt = DateTime.UtcNow,
        });
        db.SaveChanges();
    }

    private async Task<JsonNode> CreateAsNadia() =>
        (await _nadia.PostApiAsync("/children/J067/help-requests")).EnsureOk().J;

    [Fact]
    public async Task Nadia_request_notifies_karim_and_valerie_not_nadia()
    {
        SeedEndpoint("karim");
        SeedEndpoint("valerie");
        SeedEndpoint("nadia");
        var before = _factory.Push.Sent.Count;

        var created = await CreateAsNadia();
        var id = created.Int("id");
        Assert.Equal(2, created.Int("notifiedCount"));
        Assert.Equal("open", created.Str("status"));
        Assert.Contains("Un accompagnateur est prévenu", created.Str("greeting"));
        Assert.NotNull(created.Str("directCallPhone"));

        var sent = _factory.Push.Sent.Skip(before).ToList();
        Assert.Equal(new[] { "karim", "valerie" }, sent.Select(s => s.PersonaId).Distinct().OrderBy(x => x).ToArray());
        var payload = JsonNode.Parse(sent[0].Payload)!;
        Assert.Equal("Nadia demande de l’aide", payload.Str("title"));
        Assert.Contains($"aide={id}", payload.Str("url"));
        Assert.Equal($"aide-{id}", payload.Str("tag"));
    }

    [Fact]
    public async Task Incoming_lists_it_for_valerie_with_requester_phone()
    {
        var id = (await CreateAsNadia()).Int("id");

        var item = (await _valerie.GetApiAsync("/help-requests/incoming")).EnsureOk().J.Items().Single(i => i.Int("id") == id);
        Assert.Equal("Nadia", item.Str("requesterName"));
        Assert.Equal("06 00 00 00 05", item.Str("requesterPhone"));
        Assert.Equal("Axel", item.Str("childFirstName"));

        var own = (await _nadia.GetApiAsync("/help-requests/incoming")).EnsureOk().J.Items();
        Assert.DoesNotContain(own, i => i.Int("id") == id);
    }

    [Fact]
    public async Task First_seen_wins_and_requester_sees_it()
    {
        var id = (await CreateAsNadia()).Int("id");

        var first = (await _karim.PostApiAsync($"/help-requests/{id}/seen")).EnsureOk().J;
        var second = (await _valerie.PostApiAsync($"/help-requests/{id}/seen")).EnsureOk().J;
        Assert.NotNull(first.Str("seenAt"));
        Assert.Equal(first.Str("seenAt"), second.Str("seenAt"));

        var mine = (await _nadia.GetApiAsync($"/help-requests/{id}")).EnsureOk().J;
        Assert.Equal("seen", mine.Str("status"));
        Assert.Equal(HttpStatusCode.Forbidden, (await _nadia.PostApiAsync($"/help-requests/{id}/seen")).Status);
    }

    [Fact]
    public async Task Close_only_by_requester()
    {
        var id = (await CreateAsNadia()).Int("id");

        Assert.Equal(HttpStatusCode.Forbidden, (await _valerie.PostApiAsync($"/help-requests/{id}/close")).Status);
        Assert.Equal("closed", (await _nadia.PostApiAsync($"/help-requests/{id}/close")).EnsureOk().J.Str("status"));
        Assert.Equal(HttpStatusCode.Conflict, (await _nadia.PostApiAsync($"/help-requests/{id}/close")).Status);
        Assert.Equal(HttpStatusCode.Conflict, (await _karim.PostApiAsync($"/help-requests/{id}/seen")).Status);

        var incoming = (await _valerie.GetApiAsync("/help-requests/incoming")).EnsureOk().J.Items();
        Assert.DoesNotContain(incoming, i => i.Int("id") == id);
    }

    [Fact]
    public async Task No_recipient_means_zero()
    {
        async Task<HashSet<string>> Ids(HttpClient c) =>
            (await c.GetApiAsync("/children")).EnsureOk().J.Items().Select(x => x.Str("childId") ?? x.Str("id")!).ToHashSet();
        var others = (await Ids(_karim)).Union(await Ids(_nadia)).ToHashSet();
        var only = (await Ids(_valerie)).First(c => !others.Contains(c));

        var created = (await _valerie.PostApiAsync($"/children/{only}/help-requests")).EnsureOk().J;
        Assert.Equal(0, created.Int("notifiedCount"));
        Assert.Contains("Je n’ai pu prévenir personne", created.Str("greeting"));
    }

    [Fact]
    public async Task Forbidden_child()
    {
        async Task<HashSet<string>> Ids(HttpClient c) =>
            (await c.GetApiAsync("/children")).EnsureOk().J.Items().Select(x => x.Str("childId") ?? x.Str("id")!).ToHashSet();
        var karimIds = await Ids(_karim);
        var hidden = (await Ids(_valerie)).First(c => !karimIds.Contains(c));

        Assert.Equal(HttpStatusCode.Forbidden, (await _karim.PostApiAsync($"/children/{hidden}/help-requests")).Status);
    }

    [Fact]
    public async Task Throwing_sender_does_not_fail_the_request()
    {
        SeedEndpoint("karim");
        _factory.Push.Next = _ => throw new InvalidOperationException("push service down");
        try
        {
            var created = await CreateAsNadia();
            Assert.Equal("open", created.Str("status"));
        }
        finally { _factory.Push.Next = _ => PushResult.Sent; }
    }
}
