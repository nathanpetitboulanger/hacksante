using CareBridgeApi.Contracts;
using CareBridgeApi.Data;

namespace CareBridgeApi.Services;

/// <summary>"Sa journée" scoring (spec §4.2) and tips (§4.6). Owner: task B2.</summary>
public interface IDayService
{
    /// <summary>Day ribbon for the child; null when the child does not exist.</summary>
    Task<DayDto?> GetDayAsync(string childId, DateOnly date, CancellationToken ct = default);

    /// <summary>Tip for the given day (first applicable rule of §4.6). Used by Aujourd'hui and the evening feedback.</summary>
    Task<TipDto?> GetTipAsync(string childId, DateOnly date, CancellationToken ct = default);
}

public class DayService : IDayService
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;

    public DayService(CareBridgeDbContext db, IClock clock, Vocab vocab)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
    }

    public Task<DayDto?> GetDayAsync(string childId, DateOnly date, CancellationToken ct = default) =>
        throw new NotImplementedException("B2: day");

    public Task<TipDto?> GetTipAsync(string childId, DateOnly date, CancellationToken ct = default) =>
        throw new NotImplementedException("B2: tip");
}
