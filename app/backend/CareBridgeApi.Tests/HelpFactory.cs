using CareBridgeApi.Models;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;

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

/// <summary>Modèle de langue factice: <see cref="Answer"/> reçoit le dernier texte de l’adulte.</summary>
public sealed class FakeChatModel : IChatModel
{
    private int _calls;
    public Func<string, string?> Answer { get; set; } = _ => "Je suis là. Parlez-lui doucement.";
    public int Calls => _calls;
    public string? LastSystem { get; private set; }
    /// <summary>Chaque appel: dernier texte de l’adulte et prompt système (préchauffages compris).</summary>
    public System.Collections.Concurrent.ConcurrentQueue<(string User, string System)> Asked { get; } = new();

    public Task<string?> ChatAsync(string system, IReadOnlyList<ChatTurn> turns, CancellationToken ct)
    {
        Interlocked.Increment(ref _calls);
        LastSystem = system;
        var lastUser = turns.LastOrDefault(t => t.Role == "user")?.Text ?? string.Empty;
        Asked.Enqueue((lastUser, system));
        return Task.FromResult(Answer(lastUser));
    }
}

/// <summary>
/// RelaisFactory avec un <see cref="FakePushSender"/> et un <see cref="FakeChatModel"/> à la place
/// de l’envoi Web Push et d’Ollama. L’assistant est activé (chemin du modèle exercé), sans préchauffage.
/// </summary>
public class HelpFactory : RelaisFactory
{
    public FakePushSender Push { get; } = new();
    public FakeChatModel Chat { get; } = new();

    protected virtual bool AssistantEnabled => true;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseSetting("Assistant:Enabled", AssistantEnabled ? "true" : "false");
        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IPushSender>();
            services.AddSingleton<IPushSender>(Push);
            services.RemoveAll<IChatModel>();
            services.AddSingleton<IChatModel>(Chat);
            foreach (var warmup in services.Where(d => d.ImplementationType == typeof(AssistantWarmup)).ToList())
                services.Remove(warmup);
        });
    }
}

/// <summary>Même hôte, assistant désactivé (<c>Assistant:Enabled=false</c>).</summary>
public class DisabledAssistantFactory : HelpFactory
{
    protected override bool AssistantEnabled => false;
}
