using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using CareBridgeApi.Data;
using CareBridgeApi.DTOs;

namespace CareBridgeApi.Controllers;

/// <summary>
/// Analytics endpoints for ranked behaviours & interventions per child.
/// </summary>
[ApiController]
[Route("api/[controller]")]
public class AnalyticsController : ControllerBase
{
    private readonly CareBridgeDbContext _db;
    public AnalyticsController(CareBridgeDbContext db) => _db = db;

    // GET: api/Analytics/ranked-behaviours/{childId}
    [HttpGet("ranked-behaviours/{childId}")]
    public async Task<ActionResult<IEnumerable<RankedBehaviourDto>>> RankedBehaviours(string childId)
    {
        var incidents = await _db.Incidents
            .AsNoTracking()
            .Where(i => i.ChildId == childId)
            .OrderByDescending(i => i.IncidentDate)
            .Select(i => new IncidentDto
            {
                Severity = i.Severity,
                Behaviours = i.IncidentBehaviours.Select(ib => ib.BehaviourType!.BehaviourName).ToList()
            })
            .ToListAsync();
        return Ok(ComputeRankedBehaviours(incidents));
    }

    // GET: api/Analytics/ranked-interventions/{childId}
    [HttpGet("ranked-interventions/{childId}")]
    public async Task<ActionResult<IEnumerable<RankedInterventionDto>>> RankedInterventions(string childId)
    {
        var incidents = await _db.Incidents
            .AsNoTracking()
            .Where(i => i.ChildId == childId)
            .OrderByDescending(i => i.IncidentDate)
            .Select(i => new IncidentDto
            {
                Context = i.Context,
                Interventions = i.IncidentInterventions.Select(ii => new InterventionAttemptDto
                {
                    InterventionName = ii.Intervention!.InterventionName,
                    OutcomeName = ii.Outcome!.OutcomeName
                }).ToList()
            })
            .ToListAsync();
        return Ok(ComputeRankedInterventions(incidents));
    }

    // ---- shared computation (also used by ChildProfilesController.GetDetail) ----
    public static List<RankedBehaviourDto> ComputeRankedBehaviours(IEnumerable<IncidentDto> incidents)
    {
        var ordered = incidents.ToList();
        var map = new Dictionary<string, (int count, int high, int recent)>();
        for (var idx = 0; idx < ordered.Count; idx++)
        {
            var inc = ordered[idx];
            var recencyBonus = Math.Max(1, 5 - idx);
            foreach (var b in inc.Behaviours)
            {
                if (!map.TryGetValue(b, out var v)) v = (0, 0, 0);
                v.count += 1;
                if (inc.Severity == "High") v.high += 1;
                v.recent += recencyBonus;
                map[b] = v;
            }
        }

        var results = map.Select(kv =>
        {
            var (name, val) = (kv.Key, kv.Value);
            var score = val.count * 10 + val.high * 15 + val.recent * 2;
            return new RankedBehaviourDto
            {
                Name = name,
                Count = val.count,
                HighSeverityCount = val.high,
                RecentCount = val.recent,
                PriorityScore = score,
                SafetyAlert = val.high > 0 || name.ToLower().Contains("hitting")
            };
        }).OrderByDescending(r => r.PriorityScore).ToList();
        return results;
    }

    public static List<RankedInterventionDto> ComputeRankedInterventions(IEnumerable<IncidentDto> incidents)
    {
        var map = new Dictionary<string, (int attempts, int successes, int partial, int adverse, Dictionary<string, int> contexts)>();
        foreach (var inc in incidents)
        {
            foreach (var ii in inc.Interventions)
            {
                if (!map.TryGetValue(ii.InterventionName, out var v))
                {
                    v = (0, 0, 0, 0, new Dictionary<string, int>());
                }
                v.attempts += 1;
                if (ii.OutcomeName == "Successful")
                {
                    v.successes += 1;
                    if (!string.IsNullOrEmpty(inc.Context))
                        v.contexts[inc.Context] = v.contexts.GetValueOrDefault(inc.Context) + 1;
                }
                else if (ii.OutcomeName == "Partially Successful") v.partial += 1;
                else if (ii.OutcomeName == "Adverse") v.adverse += 1;
                map[ii.InterventionName] = v;
            }
        }

        var results = map.Select(kv =>
        {
            var v = kv.Value;
            var rate = v.attempts > 0 ? (int)Math.Round(v.successes * 100.0 / v.attempts) : 0;
            var bestCtx = v.contexts.OrderByDescending(c => c.Value).FirstOrDefault();
            return new RankedInterventionDto
            {
                Name = kv.Key,
                Attempts = v.attempts,
                Successes = v.successes,
                PartialSuccesses = v.partial,
                AdverseCount = v.adverse,
                SuccessRate = rate,
                BestForContext = bestCtx.Key ?? "General"
            };
        }).OrderByDescending(r => r.SuccessRate).ThenByDescending(r => r.Attempts).ToList();
        return results;
    }
}
