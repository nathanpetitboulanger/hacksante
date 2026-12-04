using System.Text.Json;
using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Services;

/// <summary>Demandes d’aide: création + envoi aux proches qui voient l’enfant, vu, fermeture, entrantes.</summary>
public interface IHelpRequestService
{
    Task<HelpRequestCreatedDto> CreateAsync(string childId, CancellationToken ct = default);
    /// <summary>Null si la demande n’existe pas.</summary>
    Task<HelpRequest?> FindAsync(int id, CancellationToken ct = default);
    Task<HelpRequestDto> MarkSeenAsync(HelpRequest request, CancellationToken ct = default);
    Task<HelpRequestDto> CloseAsync(HelpRequest request, CancellationToken ct = default);
    /// <summary>Le persona courant est-il destinataire (voit l’enfant, n’est pas le demandeur)?</summary>
    bool IsRecipient(HelpRequest request);
    Task<List<IncomingHelpDto>> IncomingAsync(CancellationToken ct = default);
    static HelpRequestDto ToDto(HelpRequest r) => new() { Id = r.Id, Status = r.Status, CreatedAt = r.CreatedAt, SeenAt = r.SeenAt };
}

/// <summary>Transition refusée (→ 409), avec un message français.</summary>
public sealed class HelpRequestException : Exception
{
    public HelpRequestException(string message) : base(message) { }
}

public class HelpRequestService : IHelpRequestService
{
    private const string GreetingNotified =
        "Je suis l’assistant de Relais, une intelligence artificielle. Un accompagnateur est prévenu et va vous rappeler. Que se passe-t-il ?";
    private const string GreetingNobody =
        "Je suis l’assistant de Relais, une intelligence artificielle. Je n’ai pu prévenir personne : utilisez le bouton d’appel ou les numéros d’urgence. Que se passe-t-il ?";

    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly PersonaContext _persona;
    private readonly IBriefService _brief;
    private readonly IPushSender _push;
    private readonly ILogger<HelpRequestService> _log;

    public HelpRequestService(CareBridgeDbContext db, IClock clock, PersonaContext persona, IBriefService brief,
        IPushSender push, ILogger<HelpRequestService> log)
    {
        _db = db;
        _clock = clock;
        _persona = persona;
        _brief = brief;
        _push = push;
        _log = log;
    }

    public async Task<HelpRequestCreatedDto> CreateAsync(string childId, CancellationToken ct = default)
    {
        var me = _persona.Persona!;
        var child = await _db.ChildProfiles.AsNoTracking().FirstOrDefaultAsync(c => c.ChildId == childId, ct);
        var canonicalId = child?.ChildId ?? childId;

        var recipients = await RecipientsAsync(canonicalId, me.PersonaId, ct);
        var request = new HelpRequest { ChildId = canonicalId, PersonaId = me.PersonaId, Status = "open", CreatedAt = _clock.LiveNow };
        _db.HelpRequests.Add(request);
        await _db.SaveChangesAsync(ct);

        var payload = JsonSerializer.Serialize(new
        {
            title = $"{me.FirstName} demande de l’aide",
            body = $"Pour {child?.FirstName ?? "l’enfant"} · touchez pour rappeler",
            url = $"/aujourdhui?aide={request.Id}",
            tag = $"aide-{request.Id}",
        }, new JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
        await FanOutAsync(recipients, payload, ct);

        var brief = await _brief.GetBriefAsync(canonicalId, ct);
        var phone = brief?.WhoToCall.FirstOrDefault()?.Phone;
        return new HelpRequestCreatedDto
        {
            Id = request.Id,
            Status = request.Status,
            NotifiedCount = recipients.Count,
            Greeting = recipients.Count > 0 ? GreetingNotified : GreetingNobody,
            DirectCallPhone = string.IsNullOrWhiteSpace(phone) ? null : phone,
        };
    }

    private async Task<List<string>> RecipientsAsync(string childId, string requesterId, CancellationToken ct)
    {
        var result = new List<string>();
        foreach (var p in await _db.Personas.AsNoTracking().OrderBy(p => p.SortOrder).ToListAsync(ct))
        {
            if (p.PersonaId == requesterId) continue;
            var ids = await PersonaContext.ResolveChildIdsAsync(_db, p, ct);
            if (ids.Contains(childId, StringComparer.OrdinalIgnoreCase)) result.Add(p.PersonaId);
        }
        return result;
    }

    private static readonly TimeSpan PushTimeout = TimeSpan.FromSeconds(5);

    /// <summary>
    /// Envoie à chaque appareil de chaque destinataire, en parallèle, avec un délai global de 5 s.
    /// Une erreur (base, envoi, délai) n’échoue jamais la demande, déjà enregistrée.
    /// </summary>
    private async Task FanOutAsync(List<string> recipients, string payload, CancellationToken ct)
    {
        if (recipients.Count == 0) return;
        try
        {
            var endpoints = await _db.PushEndpoints.AsNoTracking().Where(e => recipients.Contains(e.PersonaId)).ToListAsync(ct);
            if (endpoints.Count == 0) return;

            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(PushTimeout);
            var sends = endpoints.Select(e => SendOneAsync(e, payload, cts.Token)).ToList();
            var all = Task.WhenAll(sends);
            // Un envoi qui ignorerait l’annulation ne retient pas la réponse au-delà du délai.
            await Task.WhenAny(all, Task.Delay(PushTimeout + TimeSpan.FromMilliseconds(250), ct));
            cts.Cancel();

            var goneIds = endpoints.Zip(sends, (e, t) => (e, t))
                .Where(x => x.t.IsCompletedSuccessfully && x.t.Result == PushResult.Gone)
                .Select(x => x.e.Id).ToList();
            if (goneIds.Count > 0)
                await _db.PushEndpoints.Where(e => goneIds.Contains(e.Id)).ExecuteDeleteAsync(CancellationToken.None);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;   // le client a quitté: on ne masque pas l’annulation de la requête
        }
        catch (Exception e)
        {
            _log.LogWarning("Envoi push en échec: {Type}", e.GetType().Name);
        }
    }

    private async Task<PushResult> SendOneAsync(PushEndpoint endpoint, string payload, CancellationToken ct)
    {
        try
        {
            await Task.Yield();   // une exception synchrone de l’envoi reste dans la tâche
            return await _push.SendAsync(endpoint, payload, ct);
        }
        catch (Exception e)
        {
            _log.LogWarning("Envoi push en échec pour {Persona}: {Type}", endpoint.PersonaId, e.GetType().Name);
            return PushResult.Failed;
        }
    }

    public Task<HelpRequest?> FindAsync(int id, CancellationToken ct = default) =>
        _db.HelpRequests.FirstOrDefaultAsync(r => r.Id == id, ct);

    public bool IsRecipient(HelpRequest request) =>
        request.PersonaId != _persona.PersonaId && _persona.CanSee(request.ChildId);

    public async Task<HelpRequestDto> MarkSeenAsync(HelpRequest request, CancellationToken ct = default)
    {
        if (request.Status == "closed") throw new HelpRequestException("Cette demande d’aide est déjà fermée.");
        if (request.SeenAt is null)
        {
            request.Status = "seen";
            request.SeenAt = _clock.LiveNow;
            request.SeenByPersonaId = _persona.PersonaId;
            await _db.SaveChangesAsync(ct);
        }
        return IHelpRequestService.ToDto(request);
    }

    public async Task<HelpRequestDto> CloseAsync(HelpRequest request, CancellationToken ct = default)
    {
        if (request.Status == "closed") throw new HelpRequestException("Cette demande d’aide est déjà fermée.");
        request.Status = "closed";
        request.ClosedAt = _clock.LiveNow;
        await _db.SaveChangesAsync(ct);
        return IHelpRequestService.ToDto(request);
    }

    public async Task<List<IncomingHelpDto>> IncomingAsync(CancellationToken ct = default)
    {
        var me = _persona.PersonaId;
        var childIds = _persona.AllowedChildIds.ToList();
        var requests = await _db.HelpRequests.AsNoTracking()
            .Where(r => r.Status != "closed" && r.PersonaId != me && childIds.Contains(r.ChildId))
            .OrderByDescending(r => r.CreatedAt).ThenByDescending(r => r.Id)
            .ToListAsync(ct);
        var requesters = await _db.Personas.AsNoTracking().ToDictionaryAsync(p => p.PersonaId, ct);
        var children = await _db.ChildProfiles.AsNoTracking()
            .Where(c => childIds.Contains(c.ChildId)).ToDictionaryAsync(c => c.ChildId, c => c.FirstName, ct);
        return requests.Select(r =>
        {
            requesters.TryGetValue(r.PersonaId, out var p);
            return new IncomingHelpDto
            {
                Id = r.Id,
                ChildId = r.ChildId,
                ChildFirstName = children.GetValueOrDefault(r.ChildId, string.Empty),
                RequesterName = p?.FirstName ?? r.PersonaId,
                RequesterRole = p?.RoleLabel ?? string.Empty,
                RequesterPhone = p?.Phone,
                Status = r.Status,
                CreatedAt = r.CreatedAt,
            };
        }).ToList();
    }
}
