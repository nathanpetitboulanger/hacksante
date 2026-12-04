using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>"Retour du soir" (spec §3.4, §4.4). Owner: task B4.</summary>
[Route("api/children/{id}/feedbacks")]
public class FeedbackController : RelaisControllerBase
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly IDayService _day;

    public FeedbackController(CareBridgeDbContext db, IClock clock, IDayService day)
    {
        _db = db;
        _clock = clock;
        _day = day;
    }

    /// <summary>Latest evening feedbacks, newest first.</summary>
    [HttpGet]
    public ActionResult<List<FeedbackDto>> List(string id, [FromQuery] int? take)
    {
        if (ForbidChild(id) is { } denied) return denied;
        return Ok(new List<FeedbackDto>()); // B4
    }

    /// <summary>Saves an evening feedback; returns thanks, tomorrow's tip and an optional memory proposal.</summary>
    [HttpPost]
    public ActionResult<FeedbackResultDto> Create(string id, [FromBody] FeedbackCreateDto request)
    {
        if (ForbidChild(id) is { } denied) return denied;
        return NotYet(); // B4
    }
}
