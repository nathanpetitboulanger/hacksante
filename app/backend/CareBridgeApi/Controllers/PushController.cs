using CareBridgeApi.Data;
using CareBridgeApi.Models;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Controllers;

public sealed class PushKeysDto
{
    public string P256dh { get; set; } = string.Empty;
    public string Auth { get; set; } = string.Empty;
}

public sealed class PushSubscriptionRequest
{
    public string Endpoint { get; set; } = string.Empty;
    public PushKeysDto? Keys { get; set; }
}

public sealed class PushRemoveRequest
{
    public string Endpoint { get; set; } = string.Empty;
}

/// <summary>Abonnements Web Push: un navigateur = un profil à la fois.</summary>
[Route("api/push")]
public class PushController : RelaisControllerBase
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly VapidPublicKey _key;
    private readonly string[] _allowedHosts;

    private static readonly string[] DefaultHosts =
        { "fcm.googleapis.com", "updates.push.services.mozilla.com", "push.apple.com", "notify.windows.com" };

    public PushController(CareBridgeDbContext db, IClock clock, VapidPublicKey key, IConfiguration config)
    {
        var configured = config.GetSection("Push:AllowedHosts").Get<string[]>();
        _allowedHosts = configured is { Length: > 0 } ? configured : DefaultHosts;
        _db = db;
        _clock = clock;
        _key = key;
    }

    /// <summary>Hôte d’un vrai service push (ou sous-domaine): évite que le serveur appelle une adresse interne.</summary>
    private bool IsPushHost(string host) =>
        _allowedHosts.Any(h => host.Equals(h, StringComparison.OrdinalIgnoreCase)
                               || host.EndsWith("." + h, StringComparison.OrdinalIgnoreCase));

    [HttpGet("public-key")]
    public ActionResult<object> PublicKey() => Ok(new { publicKey = _key.Value });

    [HttpPost("subscriptions")]
    public async Task<IActionResult> Subscribe([FromBody] PushSubscriptionRequest body, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(body.Endpoint) || body.Endpoint.Length > 2048
            || !Uri.TryCreate(body.Endpoint, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps || !IsPushHost(uri.IdnHost)
            || string.IsNullOrWhiteSpace(body.Keys?.P256dh) || body.Keys.P256dh.Length > 200
            || string.IsNullOrWhiteSpace(body.Keys.Auth) || body.Keys.Auth.Length > 100)
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Requête invalide",
                detail: "Abonnement invalide: adresse https et clés requises.");

        var row = await _db.PushEndpoints.FirstOrDefaultAsync(e => e.Endpoint == body.Endpoint, ct);
        if (row is null)
        {
            _db.PushEndpoints.Add(new PushEndpoint
            {
                PersonaId = Persona.PersonaId, Endpoint = body.Endpoint,
                P256dh = body.Keys!.P256dh, Auth = body.Keys.Auth, CreatedAt = _clock.LiveNow,
            });
        }
        else
        {
            row.PersonaId = Persona.PersonaId;
            row.P256dh = body.Keys!.P256dh;
            row.Auth = body.Keys.Auth;
        }
        await _db.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPost("subscriptions/remove")]
    public async Task<IActionResult> Remove([FromBody] PushRemoveRequest body, CancellationToken ct)
    {
        await _db.PushEndpoints.Where(e => e.Endpoint == body.Endpoint).ExecuteDeleteAsync(ct);
        return NoContent();
    }
}
