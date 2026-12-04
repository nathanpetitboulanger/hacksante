using CareBridgeApi.Models;

namespace CareBridgeApi.Services;

public enum PushResult { Sent, Gone, Failed }

/// <summary>Envoie une notification Web Push à un appareil.</summary>
public interface IPushSender
{
    Task<PushResult> SendAsync(PushEndpoint endpoint, string payloadJson, CancellationToken ct);
}

/// <summary>Implémentation par défaut: n’envoie rien (remplacée par l’envoi Web Push réel).</summary>
public sealed class NoopPushSender : IPushSender
{
    public Task<PushResult> SendAsync(PushEndpoint endpoint, string payloadJson, CancellationToken ct) =>
        Task.FromResult(PushResult.Failed);
}
