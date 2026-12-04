using System.Text.Json;
using CareBridgeApi.Models;
using WebPush;

namespace CareBridgeApi.Services;

/// <summary>Clés VAPID: configuration d’abord, sinon générées une fois dans <c>vapid.json</c> (jamais commité).</summary>
public static class VapidKeys
{
    public const string DefaultSubject = "mailto:demo@relais.invalid";

    private sealed record Stored(string PublicKey, string PrivateKey);

    public static (string Subject, string PublicKey, string PrivateKey) Load(IConfiguration config, string dbDirectory)
    {
        var subject = config["Push:Subject"];
        if (string.IsNullOrWhiteSpace(subject)) subject = DefaultSubject;

        var pub = config["Push:PublicKey"];
        var priv = config["Push:PrivateKey"];
        if (!string.IsNullOrWhiteSpace(pub) && !string.IsNullOrWhiteSpace(priv)) return (subject, pub, priv);

        var path = Path.Combine(dbDirectory, "vapid.json");
        if (File.Exists(path))
        {
            try
            {
                var stored = JsonSerializer.Deserialize<Stored>(File.ReadAllText(path),
                    new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
                if (stored is not null && !string.IsNullOrWhiteSpace(stored.PublicKey) && !string.IsNullOrWhiteSpace(stored.PrivateKey))
                    return (subject, stored.PublicKey, stored.PrivateKey);
            }
            catch (JsonException) { /* fichier abîmé: on régénère */ }
        }

        var keys = VapidHelper.GenerateVapidKeys();
        Directory.CreateDirectory(dbDirectory);
        File.WriteAllText(path, JsonSerializer.Serialize(new Stored(keys.PublicKey, keys.PrivateKey)));
        return (subject, keys.PublicKey, keys.PrivateKey);
    }
}

/// <summary>Clé publique VAPID (pour l’abonnement côté navigateur).</summary>
public sealed record VapidPublicKey(string Value);

/// <summary>Envoi Web Push réel (VAPID). 404/410 = abonnement expiré.</summary>
public sealed class WebPushSender : IPushSender, IDisposable
{
    private readonly VapidDetails _vapid;
    private readonly WebPushClient _client = new();

    public WebPushSender((string Subject, string PublicKey, string PrivateKey) keys) =>
        _vapid = new VapidDetails(keys.Subject, keys.PublicKey, keys.PrivateKey);

    public async Task<PushResult> SendAsync(PushEndpoint endpoint, string payloadJson, CancellationToken ct)
    {
        try
        {
            var sub = new WebPush.PushSubscription(endpoint.Endpoint, endpoint.P256dh, endpoint.Auth);
            await _client.SendNotificationAsync(sub, payloadJson, _vapid, ct);
            return PushResult.Sent;
        }
        catch (WebPushException e) when (e.StatusCode is System.Net.HttpStatusCode.NotFound or System.Net.HttpStatusCode.Gone)
        {
            return PushResult.Gone;
        }
        catch (WebPushException)
        {
            return PushResult.Failed;
        }
        catch (FormatException)
        {
            return PushResult.Failed;   // clés d’abonnement invalides
        }
    }

    public void Dispose() => _client.Dispose();
}
