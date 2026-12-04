using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>Demo tooling (spec §3.4, P1-1). Requires X-Persona.</summary>
[Route("api/demo")]
public class DemoController : RelaisControllerBase
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly ILogger<DemoController> _logger;

    public DemoController(CareBridgeDbContext db, IClock clock, Vocab vocab, ILogger<DemoController> logger)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _logger = logger;
    }

    /// <summary>Deletes, recreates and reseeds the database (for rehearsals). Returns the new health counts.</summary>
    [HttpPost("reset")]
    public async Task<ActionResult<HealthDto>> Reset(CancellationToken ct)
    {
        _logger.LogWarning("Demo reset requested by {Persona}", Persona.PersonaId);
        await _db.Database.EnsureDeletedAsync(ct);
        await _db.Database.EnsureCreatedAsync(ct);
        SchemaPatch.Apply(_db);
        DbSeeder.SeedIfEmpty(_db, _logger);
        _vocab.Invalidate();
        return Ok(await MetaController.BuildHealthAsync(_db, _clock, ct));
    }
}
