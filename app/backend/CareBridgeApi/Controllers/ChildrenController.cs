using CareBridgeApi.Contracts;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>Children, understanding (spec §3.4). Owner: task B2. Requires X-Persona.</summary>
[Route("api/children")]
public class ChildrenController : RelaisControllerBase
{
    private readonly IInsightsService _insights;
    private readonly IBriefService _brief;
    private readonly IDayService _day;
    private readonly IClock _clock;

    public ChildrenController(IInsightsService insights, IBriefService brief, IDayService day, IClock clock)
    {
        _insights = insights;
        _brief = brief;
        _day = day;
        _clock = clock;
    }

    /// <summary>The children the current persona may see.</summary>
    [HttpGet]
    public async Task<ActionResult<List<ChildSummaryDto>>> List(CancellationToken ct) =>
        Ok(await _insights.GetChildSummariesAsync(Persona.AllowedChildIds, ct));

    /// <summary>Child profile, audience-filtered.</summary>
    [HttpGet("{id}")]
    public async Task<ActionResult<ChildProfileDto>> Get(string id, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var dto = await _insights.GetProfileAsync(id, ct);
        return dto is null ? NotFoundProblem("Enfant introuvable.") : Ok(dto);
    }

    /// <summary>"Les 5 choses à savoir".</summary>
    [HttpGet("{id}/brief")]
    public async Task<ActionResult<BriefDto>> Brief(string id, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var dto = await _brief.GetBriefAsync(id, ct);
        return dto is null ? NotFoundProblem("Enfant introuvable.") : Ok(dto);
    }

    /// <summary>"Sa journée" for a date (default: the demo clock's today).</summary>
    [HttpGet("{id}/day")]
    public async Task<ActionResult<DayDto>> Day(string id, [FromQuery] DateOnly? date, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var dto = await _day.GetDayAsync(id, date ?? _clock.Today, ct);
        return dto is null ? NotFoundProblem("Enfant introuvable.") : Ok(dto);
    }

    /// <summary>Insights; <paramref name="source"/> = EXCEL | APP | FAMILLE (all when omitted).</summary>
    [HttpGet("{id}/insights")]
    public async Task<ActionResult<InsightsDto>> Insights(string id, [FromQuery] string? source, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var dto = await _insights.GetInsightsAsync(id, source, ct);
        return dto is null ? NotFoundProblem("Enfant introuvable.") : Ok(dto);
    }

    /// <summary>Episode history, newest first.</summary>
    [HttpGet("{id}/episodes")]
    public async Task<ActionResult<List<EpisodeDto>>> Episodes(string id, [FromQuery] EpisodeQuery query, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        return Ok(await _insights.GetEpisodesAsync(id, query, ct));
    }

    /// <summary>Month view; <paramref name="month"/> = yyyy-MM (default: the demo clock's month).</summary>
    [HttpGet("{id}/calendar")]
    public async Task<ActionResult<CalendarDto>> Calendar(string id, [FromQuery] string? month, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        var dto = await _insights.GetCalendarAsync(id, month, ct);
        return dto is null ? NotFoundProblem("Enfant introuvable.") : Ok(dto);
    }
}
