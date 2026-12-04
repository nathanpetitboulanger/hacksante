using CareBridgeApi.Models;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace CareBridgeApi.Tests;

/// <summary>Envoi push factice: enregistre ce qui part, sans réseau.</summary>
public sealed class FakePushSender : IPushSender
{
    public List<(string PersonaId, string Payload)> Sent { get; } = new();
    public Func<PushEndpoint, PushResult> Next { get; set; } = _ => PushResult.Sent;

    public Task<PushResult> SendAsync(PushEndpoint endpoint, string payloadJson, CancellationToken ct)
    {
        var result = Next(endpoint);
        lock (Sent) Sent.Add((endpoint.PersonaId, payloadJson));
        return Task.FromResult(result);
    }
}

/// <summary>RelaisFactory avec un <see cref="FakePushSender"/> à la place de l’envoi Web Push réel.</summary>
public class HelpFactory : RelaisFactory
{
    public FakePushSender Push { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IPushSender>();
            services.AddSingleton<IPushSender>(Push);
        });
    }
}
