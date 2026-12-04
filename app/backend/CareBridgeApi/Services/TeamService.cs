using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Services;

/// <summary>
/// Establishment insights for the referent ("L'équipe", spec §8.2 P2-1, §1.2): what the whole Excel
/// incident journal teaches, plus the referent's own children. Every number is computed from the data.
/// </summary>
public interface ITeamService
{
    Task<TeamInsightsDto> GetInsightsAsync(IReadOnlyList<string> childIds, CancellationToken ct = default);
}

public class TeamService : ITeamService
{
    /// <summary>A strategy needs this many tries before it is ranked establishment-wide.</summary>
    public const int MinTried = 10;

    private static readonly string[] LevelOrder = { "tension", "watch", "calm" };

    private readonly CareBridgeDbContext _db;
    private readonly Vocab _vocab;
    private readonly IInsightsService _insights;

    public TeamService(CareBridgeDbContext db, Vocab vocab, IInsightsService insights)
    {
        _db = db;
        _vocab = vocab;
        _insights = insights;
    }

    public async Task<TeamInsightsDto> GetInsightsAsync(IReadOnlyList<string> childIds, CancellationToken ct = default)
    {
        // The establishment's own journal: Excel incidents only (family and app episodes happen elsewhere).
        var eps = await _db.Incidents.AsNoTracking()
            .Where(i => i.Source == "EXCEL")
            .OrderBy(i => i.IncidentDate).ThenBy(i => i.IncidentId)
            .ToListAsync(ct);
        var fileTriggers = (await _db.ChildProfiles.AsNoTracking()
                .Select(c => new { c.ChildId, c.KnownTriggerCodes })
                .ToListAsync(ct))
            .ToDictionary(c => c.ChildId, c => PersonaContext.SplitCodes(c.KnownTriggerCodes).ToHashSet());

        var dto = new TeamInsightsDto
        {
            Scope = new TeamScopeDto
            {
                Episodes = eps.Count,
                Children = fileTriggers.Count,
                ChildrenWithEpisodes = eps.Select(e => e.ChildId).Distinct().Count(),
                Staff = await _db.StaffMembers.CountAsync(ct),
                From = eps.Count == 0 ? null : ChildFacts.DateOf(eps[0]),
                To = eps.Count == 0 ? null : ChildFacts.DateOf(eps[^1]),
            },
            KnowsChild = new TeamComparisonDto
            {
                Risk = Ratio(eps.Where(e => e.ResponderKnowsChild == false), ChildFacts.IsBrokeOut),
                Baseline = Ratio(eps.Where(e => e.ResponderKnowsChild == true), ChildFacts.IsBrokeOut),
            },
            FamilyInformed = Ratio(eps, e => e.FamilyInformed == true),
            EarlySigns = Ratio(eps, e => ChildFacts.Codes(e.SignCodes).Count > 0),
            MedianMinutesCalmed = Median(eps.Where(ChildFacts.IsCalmed).Select(e => e.DurationMinutes)),
            MedianMinutesBrokeOut = Median(eps.Where(ChildFacts.IsBrokeOut).Select(e => e.DurationMinutes)),
            Staffing = new TeamComparisonDto
            {
                Risk = Ratio(eps.Where(e => e.StaffPlanned is not null && e.StaffPresent < e.StaffPlanned), ChildFacts.IsBrokeOut),
                Baseline = Ratio(eps.Where(e => e.StaffPlanned is not null && e.StaffPresent >= e.StaffPlanned), ChildFacts.IsBrokeOut),
            },
        };

        var identified = eps.Where(e => !string.IsNullOrEmpty(e.TriggerCode) && e.TriggerCode != ChildFacts.Unidentified).ToList();
        dto.NewTriggers = Ratio(identified, e =>
            !(fileTriggers.TryGetValue(e.ChildId, out var known) && known.Contains(e.TriggerCode!)));

        var stats = ChildFacts.StrategyStats(eps).Values.Where(s => s.Tried >= MinTried).ToList();
        dto.BestStrategies = stats
            .Where(s => Polarity(s.Code) != "avoid")
            .OrderByDescending(s => s.Rate).ThenByDescending(s => s.Tried).ThenBy(s => s.Code)
            .Take(5)
            .Select(StrategyDto)
            .ToList();
        dto.AvoidStrategies = stats
            .Where(s => Polarity(s.Code) == "avoid")
            .OrderBy(s => s.Rate).ThenByDescending(s => s.Tried).ThenBy(s => s.Code)
            .Take(3)
            .Select(StrategyDto)
            .ToList();

        dto.Heatmap = eps
            .Where(e => e.IncidentDate.DayOfWeek is >= DayOfWeek.Monday and <= DayOfWeek.Friday)
            .GroupBy(e => (Fr.IsoWeekday(e.IncidentDate.DayOfWeek), ChildFacts.SlotOf(e)))
            .OrderBy(g => g.Key.Item1).ThenBy(g => g.Key.Item2)
            .Select(g => new HeatmapCellDto { Weekday = g.Key.Item1, Slot = g.Key.Item2, Count = g.Count(), BrokeOut = g.Count(ChildFacts.IsBrokeOut) })
            .ToList();

        dto.ByPlace = eps
            .Where(ChildFacts.AtDitep)
            .GroupBy(e => e.PlaceId!)
            .Select(g =>
            {
                var code = _vocab.Place(g.Key);
                return new TeamPlaceDto
                {
                    Code = code.Code,
                    Label = code.Label,
                    Icon = code.Icon,
                    Count = g.Count(),
                    BrokeOut = g.Count(ChildFacts.IsBrokeOut),
                };
            })
            .OrderByDescending(p => p.Count).ThenBy(p => p.Code)
            .ToList();

        dto.TopTriggers = identified
            .GroupBy(e => e.TriggerCode!)
            .Select(g =>
            {
                var code = _vocab.Code(g.Key, "DECLENCHEUR");
                return new CodeCountDto { Code = code.Code, Label = code.Label, Icon = code.Icon, Count = g.Count() };
            })
            .OrderByDescending(t => t.Count).ThenBy(t => t.Code)
            .Take(5)
            .ToList();

        dto.Children = await ChildrenAsync(childIds, ct);
        return dto;
    }

    private async Task<List<TeamChildDto>> ChildrenAsync(IReadOnlyList<string> childIds, CancellationToken ct)
    {
        var list = new List<TeamChildDto>();
        foreach (var summary in await _insights.GetChildSummariesAsync(childIds, ct))
        {
            var insights = await _insights.GetInsightsAsync(summary.Id, null, ct);
            list.Add(new TeamChildDto
            {
                Id = summary.Id,
                FirstName = summary.FirstName,
                Age = summary.Age,
                Sex = summary.Sex,
                UnitName = summary.UnitName,
                AvatarSeed = summary.AvatarSeed,
                TodayLevel = summary.TodayLevel,
                TodayReason = summary.TodayReason,
                Episodes30d = summary.Episodes30d,
                LastEpisodeOn = summary.LastEpisodeOn,
                Episodes = insights?.Kpis.Episodes ?? 0,
                NewTriggers = insights?.ByTrigger.Where(t => t.InFile == false && t.Count >= 2).ToList() ?? new(),
                Discoveries = insights?.Discoveries.Take(2).ToList() ?? new(),
            });
        }
        return list
            .OrderBy(c => Array.IndexOf(LevelOrder, c.TodayLevel) is var i && i < 0 ? LevelOrder.Length : i)
            .ThenByDescending(c => c.NewTriggers.Count)
            .ThenByDescending(c => c.Episodes)
            .ThenBy(c => c.FirstName, StringComparer.Ordinal)
            .ToList();
    }

    private string? Polarity(string code) => _vocab.Find(code, "DESESCALADE")?.Polarity;

    private StrategyStatDto StrategyDto(ChildFacts.StrategyStat s)
    {
        var code = _vocab.Code(s.Code, "DESESCALADE");
        return new StrategyStatDto
        {
            Code = s.Code,
            Label = code.Label,
            Icon = code.Icon,
            Tried = s.Tried,
            Helped = s.Helped,
            Rate = Math.Round(s.Rate, 3),
            GlobalRate = Math.Round(s.Rate, 3),
            GlobalTried = s.Tried,
        };
    }

    private static RatioDto Ratio(IEnumerable<Incident> set, Func<Incident, bool> predicate)
    {
        var list = set as IReadOnlyCollection<Incident> ?? set.ToList();
        var count = list.Count(predicate);
        return new RatioDto { Count = count, Of = list.Count, Rate = list.Count == 0 ? 0 : Math.Round((double)count / list.Count, 3) };
    }

    private static double? Median(IEnumerable<int?> values)
    {
        var v = values.Where(x => x is not null).Select(x => (double)x!.Value).OrderBy(x => x).ToList();
        if (v.Count == 0) return null;
        return v.Count % 2 == 1 ? v[v.Count / 2] : (v[v.Count / 2 - 1] + v[v.Count / 2]) / 2.0;
    }
}
