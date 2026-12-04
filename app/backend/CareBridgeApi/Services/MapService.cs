using CareBridgeApi.Contracts;
using CareBridgeApi.Data;

namespace CareBridgeApi.Services;

public enum ZoneDeleteResult
{
    Deleted,
    NotFound,
    /// <summary>Seeded or automatic zones cannot be deleted (spec §3.4: user zones only).</summary>
    NotUserZone,
}

/// <summary>Carte: site plan stats by place and slot, geo zones and points (spec §4.3). Owner: task B3.</summary>
public interface IMapService
{
    /// <summary>Null when the child does not exist.</summary>
    Task<MapDto?> GetMapAsync(string childId, CancellationToken ct = default);

    Task<ZoneDto> CreateZoneAsync(string childId, ZoneCreateDto request, CancellationToken ct = default);

    /// <summary>Child the zone belongs to (for the access check), null when unknown.</summary>
    Task<string?> GetZoneChildIdAsync(int zoneId, CancellationToken ct = default);

    Task<ZoneDeleteResult> DeleteZoneAsync(int zoneId, CancellationToken ct = default);
}

public class MapService : IMapService
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;

    public MapService(CareBridgeDbContext db, IClock clock, Vocab vocab, PersonaContext persona)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _persona = persona;
    }

    public Task<MapDto?> GetMapAsync(string childId, CancellationToken ct = default) =>
        throw new NotImplementedException("B3: map");

    public Task<ZoneDto> CreateZoneAsync(string childId, ZoneCreateDto request, CancellationToken ct = default) =>
        throw new NotImplementedException("B3: create zone");

    public Task<string?> GetZoneChildIdAsync(int zoneId, CancellationToken ct = default) =>
        throw new NotImplementedException("B3: zone lookup");

    public Task<ZoneDeleteResult> DeleteZoneAsync(int zoneId, CancellationToken ct = default) =>
        throw new NotImplementedException("B3: delete zone");
}
