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
        var existing = ReadValid(path);
        if (existing is not null) return (subject, existing.PublicKey, existing.PrivateKey);

        var keys = VapidHelper.GenerateVapidKeys();
        Directory.CreateDirectory(dbDirectory);
        // Écriture dans un fichier temporaire privé (0600), puis déplacement atomique.
        var tmp = Path.Combine(dbDirectory, $"vapid.{Guid.NewGuid():N}.tmp");
        try
        {
            var options = new FileStreamOptions { Mode = FileMode.CreateNew, Access = FileAccess.Write };
            if (!OperatingSystem.IsWindows()) options.UnixCreateMode = UnixFileMode.UserRead | UnixFileMode.UserWrite;
            using (var fs = new FileStream(tmp, options))
                JsonSerializer.Serialize(fs, new Stored(keys.PublicKey, keys.PrivateKey));

            // Un fichier absent ou invalide est remplacé; un fichier valide apparu entre-temps (démarrage
            // concurrent) l’emporte.
            if (File.Exists(path))
            {
                var winner = ReadValid(path);
                if (winner is not null) return (subject, winner.PublicKey, winner.PrivateKey);
                File.Move(tmp, path, overwrite: true);
            }
            else
            {
                try { File.Move(tmp, path, overwrite: false); }
                catch (IOException) when (ReadValid(path) is { } winner)
                {
                    return (subject, winner.PublicKey, winner.PrivateKey);
                }
            }
        }
        finally
        {
            try { File.Delete(tmp); } catch (IOException) { /* best effort */ }
        }
        return (subject, keys.PublicKey, keys.PrivateKey);
    }

    private static Stored? ReadValid(string path)
    {
        try
        {
            if (!File.Exists(path)) return null;
            var stored = JsonSerializer.Deserialize<Stored>(File.ReadAllText(path),
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
            return stored is not null && !string.IsNullOrWhiteSpace(stored.PublicKey)
                && !string.IsNullOrWhiteSpace(stored.PrivateKey) ? stored : null;
        }
        catch (Exception e) when (e is JsonException or IOException) { return null; }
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
