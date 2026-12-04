using CareBridgeApi.Contracts;
using CareBridgeApi.Data;

namespace CareBridgeApi.Services;

/// <summary>"Les 5 choses à savoir" (spec §4.5). Owner: task B2.</summary>
public interface IBriefService
{
    /// <summary>Brief for the current persona's audience; null when the child does not exist.</summary>
    Task<BriefDto?> GetBriefAsync(string childId, CancellationToken ct = default);
}

public class BriefService : IBriefService
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;

    public BriefService(CareBridgeDbContext db, IClock clock, Vocab vocab, PersonaContext persona)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _persona = persona;
    }

    public Task<BriefDto?> GetBriefAsync(string childId, CancellationToken ct = default) =>
        throw new NotImplementedException("B2: brief");
}
