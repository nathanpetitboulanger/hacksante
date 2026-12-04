using System.Text.Json;
using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Controllers;

/// <summary>Bootstrap: health and app metadata (open routes, no persona needed).</summary>
[Route("api")]
public class MetaController : RelaisControllerBase
{
    public const string Brand = "Relais";
    public const string DataNotice = "Données fictives — DITEP « Les Crêtes »";

    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly ILogger<MetaController> _logger;

    public MetaController(CareBridgeDbContext db, IClock clock, Vocab vocab, ILogger<MetaController> logger)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _logger = logger;
    }

    /// <summary>Liveness + row counts (0 before seeding).</summary>
    [HttpGet("health")]
    public async Task<ActionResult<HealthDto>> Health(CancellationToken ct)
    {
        try
        {
            return Ok(await BuildHealthAsync(_db, _clock, ct));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Health: database check failed");
            return StatusCode(StatusCodes.Status503ServiceUnavailable,
                new HealthDto { Status = "error", Db = "error", DemoNow = _clock.Now });
        }
    }

    public static async Task<HealthDto> BuildHealthAsync(CareBridgeDbContext db, IClock clock, CancellationToken ct = default) => new()
    {
        Status = "ok",
        Db = "ok",
        DemoNow = clock.Now,
        Counts = new HealthCountsDto
        {
            Children = await db.ChildProfiles.CountAsync(ct),
            Incidents = await db.Incidents.CountAsync(ct),
            Events = await db.LifeEvents.CountAsync(ct),
            Staff = await db.StaffMembers.CountAsync(ct),
            Places = await db.Places.CountAsync(ct),
            Units = await db.Units.CountAsync(ct),
            Rhythm = await db.WeeklyRhythm.CountAsync(ct),
            CalendarDays = await db.CalendarDays.CountAsync(ct),
            Codes = await db.Codes.CountAsync(ct),
            ForumPosts = await db.ForumPosts.CountAsync(ct),
        },
    };

    /// <summary>Brand, demo clock, slots, places, units, full vocabulary (both levels), forum topics.</summary>
    [HttpGet("meta")]
    public async Task<ActionResult<MetaDto>> Meta(CancellationToken ct)
    {
        var rhythm = await _db.WeeklyRhythm.AsNoTracking()
            .Select(r => new { r.Slot, r.Label, r.Start, r.End })
            .ToListAsync(ct);
        var slots = rhythm
            .GroupBy(r => r.Slot)
            .OrderBy(g => SlotOrder(g.Key))
            .Select(g =>
            {
                // The most frequent label and hours across units (each unit has its own timetable).
                var typical = g.GroupBy(r => (r.Label, r.Start, r.End)).OrderByDescending(x => x.Count()).First().Key;
                var v = _vocab.Find(g.Key, "CRENEAU");
                return new SlotDto
                {
                    Id = g.Key,
                    Label = FrenchText.Apostrophes(typical.Label ?? g.Key),
                    Simple = FrenchText.Apostrophes(v?.Simple ?? typical.Label ?? g.Key),
                    Start = typical.Start?.ToString("HH:mm") ?? string.Empty,
                    End = typical.End?.ToString("HH:mm") ?? string.Empty,
                    Icon = v?.Icon ?? "clock",
                };
            })
            .ToList();

        var places = (await _db.Places.AsNoTracking().OrderBy(p => p.PlaceId).ToListAsync(ct))
            .Select(p =>
            {
                var v = _vocab.Find(p.PlaceId, "LIEU");
                return new PlaceDto
                {
                    Id = p.PlaceId,
                    Label = FrenchText.Apostrophes(p.Label),
                    Simple = FrenchText.Apostrophes(p.LabelSimple ?? v?.Simple ?? p.Label),
                    Icon = p.Icon ?? v?.Icon,
                    SpaceType = p.SpaceType,
                    Characteristics = FrenchText.ApostrophesOrNull(p.Characteristics),
                    Outdoor = p.Outdoor,
                };
            })
            .ToList();

        var units = await _db.Units.AsNoTracking().OrderBy(u => u.UnitId)
            .Select(u => new UnitDto { Id = u.UnitId, Name = u.Name, Type = u.Type, AgeMin = u.AgeMin, AgeMax = u.AgeMax })
            .ToListAsync(ct);

        var codes = new Dictionary<string, List<CodeFullDto>>();
        foreach (var (family, entries) in _vocab.Families)
        {
            if (family is "LIEU" or "CRENEAU") continue; // served as places / slots
            var inTable = entries.Values.Any(e => e.InCodesTable);
            var keepVocabOnly = VocabCatalog.VocabOnlyFamilies.Contains(family);
            if (!inTable && !keepVocabOnly) continue;  // before seeding: only the vocab-only families
            codes[family] = entries.Values
                .Where(e => e.InCodesTable || keepVocabOnly)
                .OrderBy(e => e.Code, StringComparer.Ordinal)
                .Select(_vocab.Full)
                .ToList();
        }

        return Ok(new MetaDto
        {
            Brand = Brand,
            DemoNow = _clock.Now,
            Today = _clock.Today,
            DataNotice = DataNotice,
            Slots = slots,
            Places = places,
            Units = units,
            Codes = codes,
            ForumTopics = _vocab.ForumTopics.ToList(),
            AboutData = ReadAboutData(),
        });
    }

    private static int SlotOrder(string slot) =>
        slot.Length > 1 && int.TryParse(slot.AsSpan(1), out var n) ? n : 99;

    private List<string> ReadAboutData()
    {
        var path = SeedFiles.Excel("lisezmoi.json");
        if (!System.IO.File.Exists(path)) return new List<string>();
        try
        {
            using var doc = JsonDocument.Parse(System.IO.File.ReadAllText(path));
            return doc.RootElement.ValueKind == JsonValueKind.Array
                ? doc.RootElement.EnumerateArray()
                    .Select(e => e.ValueKind == JsonValueKind.String ? e.GetString() : e.ToString())
                    .Where(s => !string.IsNullOrWhiteSpace(s))
                    .Select(s => s!)
                    .ToList()
                : new List<string>();
        }
        catch (JsonException ex)
        {
            _logger.LogWarning(ex, "Meta: cannot read {Path}", path);
            return new List<string>();
        }
    }
}
