using CareBridgeApi.Contracts;
using CareBridgeApi.Data;

namespace CareBridgeApi.Services;

/// <summary>"Ça monte" ranking, Plan B, generic guidance by age band, observations (spec §4.6, §4.10). Owner: task B3.</summary>
public interface IGuidanceService
{
    /// <summary><paramref name="level"/> 1..3; <paramref name="signs"/> PRE_* codes. Null when the child does not exist.</summary>
    Task<GuidanceDto?> GetGuidanceAsync(string childId, int level, IReadOnlyList<string> signs, string? placeId, CancellationToken ct = default);

    /// <summary><paramref name="ageBand"/>: 6-10 | 11-14 | 15-18.</summary>
    Task<GuidanceDto> GetGenericAsync(string ageBand, int level, CancellationToken ct = default);

    /// <summary>Stores a "Ça aide / Pas d'effet" tap in the colleague's CurrentObservations.</summary>
    Task RecordObservationAsync(string childId, ObservationCreateRequest request, CancellationToken ct = default);
}

public class GuidanceService : IGuidanceService
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;

    public GuidanceService(CareBridgeDbContext db, IClock clock, Vocab vocab, PersonaContext persona)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _persona = persona;
    }

    public Task<GuidanceDto?> GetGuidanceAsync(string childId, int level, IReadOnlyList<string> signs, string? placeId, CancellationToken ct = default) =>
        throw new NotImplementedException("B3: guidance");

    public Task<GuidanceDto> GetGenericAsync(string ageBand, int level, CancellationToken ct = default) =>
        throw new NotImplementedException("B3: generic guidance");

    public Task RecordObservationAsync(string childId, ObservationCreateRequest request, CancellationToken ct = default) =>
        throw new NotImplementedException("B3: observations");
}
