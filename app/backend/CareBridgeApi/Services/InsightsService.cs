using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Services;

/// <summary>
/// Child understanding: summaries, profile (audience-filtered), insights, episodes, calendar (spec §3.4, §4.7).
/// Owner: task B2. Methods that are not implemented yet throw <see cref="NotImplementedException"/> (→ HTTP 501).
/// </summary>
public interface IInsightsService
{
    /// <summary>Summaries for the child list and the session (in the given order).</summary>
    Task<List<ChildSummaryDto>> GetChildSummariesAsync(IReadOnlyList<string> childIds, CancellationToken ct = default);

    /// <summary>Profile filtered for the current persona's audience; null when the child does not exist.</summary>
    Task<ChildProfileDto?> GetProfileAsync(string childId, CancellationToken ct = default);

    /// <summary><paramref name="source"/>: EXCEL | APP | FAMILLE | null (all).</summary>
    Task<InsightsDto?> GetInsightsAsync(string childId, string? source, CancellationToken ct = default);

    Task<List<EpisodeDto>> GetEpisodesAsync(string childId, EpisodeQuery query, CancellationToken ct = default);

    /// <summary><paramref name="month"/>: "yyyy-MM" (null → the demo clock's month).</summary>
    Task<CalendarDto?> GetCalendarAsync(string childId, string? month, CancellationToken ct = default);
}

public class InsightsService : IInsightsService
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;

    public InsightsService(CareBridgeDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    /// <summary>
    /// Working first version (T0): identity + episode counts. TODO B2: todayLevel / todayReason from DayService.
    /// </summary>
    public async Task<List<ChildSummaryDto>> GetChildSummariesAsync(IReadOnlyList<string> childIds, CancellationToken ct = default)
    {
        if (childIds.Count == 0) return new List<ChildSummaryDto>();

        var children = await _db.ChildProfiles.AsNoTracking()
            .Where(c => childIds.Contains(c.ChildId))
            .Select(c => new { c.ChildId, c.FirstName, c.AgeAtStart, c.BirthYear, c.Sex, c.UnitId })
            .ToListAsync(ct);
        var units = await _db.Units.AsNoTracking().ToDictionaryAsync(u => u.UnitId, u => u.Name, ct);

        var since = _clock.Now.AddDays(-30);
        var now = _clock.LiveNow;
        var stats = await _db.Incidents.AsNoTracking()
            .Where(i => childIds.Contains(i.ChildId) && i.IncidentDate <= now)
            .GroupBy(i => i.ChildId)
            .Select(g => new
            {
                ChildId = g.Key,
                Last = g.Max(i => i.IncidentDate),
                Recent = g.Count(i => i.IncidentDate >= since),
            })
            .ToDictionaryAsync(x => x.ChildId, ct);

        return childIds
            .Select(id => children.FirstOrDefault(c => c.ChildId == id))
            .Where(c => c is not null)
            .Select(c =>
            {
                stats.TryGetValue(c!.ChildId, out var s);
                return new ChildSummaryDto
                {
                    Id = c.ChildId,
                    FirstName = c.FirstName,
                    Age = c.AgeAtStart ?? (c.BirthYear is int y ? _clock.Today.Year - y : null),
                    Sex = c.Sex,
                    UnitName = c.UnitId is not null && units.TryGetValue(c.UnitId, out var n) ? n : null,
                    AvatarSeed = c.ChildId,
                    TodayLevel = "calm",
                    Episodes30d = s?.Recent ?? 0,
                    LastEpisodeOn = s is null ? null : DateOnly.FromDateTime(s.Last),
                };
            })
            .ToList();
    }

    public Task<ChildProfileDto?> GetProfileAsync(string childId, CancellationToken ct = default) =>
        throw new NotImplementedException("B2: child profile");

    public Task<InsightsDto?> GetInsightsAsync(string childId, string? source, CancellationToken ct = default) =>
        throw new NotImplementedException("B2: insights");

    public Task<List<EpisodeDto>> GetEpisodesAsync(string childId, EpisodeQuery query, CancellationToken ct = default) =>
        Task.FromResult(new List<EpisodeDto>()); // B2

    public Task<CalendarDto?> GetCalendarAsync(string childId, string? month, CancellationToken ct = default) =>
        throw new NotImplementedException("B2: calendar");
}
