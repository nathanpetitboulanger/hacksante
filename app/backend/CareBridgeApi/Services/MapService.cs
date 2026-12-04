using System.Text.Json;
using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Services;

public enum ZoneDeleteResult
{
    Deleted,
    NotFound,
    /// <summary>Seeded zones cannot be deleted (user and auto zones can, spec §3.4, §4.3).</summary>
    NotUserZone,
}

/// <summary>Carte: site plan stats by place and slot, geo zones and points (spec §4.3). Owner: task B3.</summary>
public interface IMapService
{
    /// <summary>
    /// Null when the child does not exist. <paramref name="establishment"/> = true: the site plan shows the whole
    /// DITEP's episodes (thresholds 20 / 50) instead of this child's (thresholds 1 / 3).
    /// </summary>
    Task<MapDto?> GetMapAsync(string childId, bool establishment = false, CancellationToken ct = default);

    Task<ZoneDto> CreateZoneAsync(string childId, ZoneCreateDto request, CancellationToken ct = default);

    /// <summary>Child the zone belongs to (for the access check), null when unknown.</summary>
    Task<string?> GetZoneChildIdAsync(int zoneId, CancellationToken ct = default);

    Task<ZoneDeleteResult> DeleteZoneAsync(int zoneId, CancellationToken ct = default);

    /// <summary>
    /// Spec §4.3 (P1-3): ≥ 2 located episodes within ~150 m of the point and no zone covering it → a difficult place
    /// to propose. Without a point, around the latest located app episode. Null when there is nothing to propose.
    /// </summary>
    Task<ZoneProposalDto?> GetZoneProposalAsync(string childId, double? lat, double? lng, CancellationToken ct = default);
}

public class MapService : IMapService
{
    private static readonly string[] Slots = { "S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "S9" };

    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;

    public MapService(CareBridgeDbContext db, IClock clock, Vocab vocab, PersonaContext persona)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _persona = persona;
    }

    // ------------------------------------------------------------------
    // Generated geometry (Seed/generated/site-plan.json, geo.json), read once
    // ------------------------------------------------------------------

    private sealed class SitePlanFile
    {
        public string ViewBox { get; set; } = "0 0 360 520";
        public List<SitePlanPlace> Places { get; set; } = new();
    }

    private sealed class SitePlanPlace
    {
        public string Id { get; set; } = string.Empty;
        public string Label { get; set; } = string.Empty;
        public string? LabelSimple { get; set; }
        public string? Icon { get; set; }
        public string? Kind { get; set; }
        public double X { get; set; }
        public double Y { get; set; }
        public double W { get; set; }
        public double H { get; set; }
    }

    private sealed class GeoFile
    {
        public double[]? Center { get; set; }
        public double[][]? Bounds { get; set; }
        public GeoHome? Home { get; set; }
        public GeoPlace? Ditep { get; set; }
    }

    private sealed class GeoHome
    {
        public string? ChildId { get; set; }
        public string Label { get; set; } = string.Empty;
        public double Lat { get; set; }
        public double Lng { get; set; }
    }

    private sealed class GeoPlace
    {
        public string Label { get; set; } = string.Empty;
        public double Lat { get; set; }
        public double Lng { get; set; }
    }

    private static readonly JsonSerializerOptions ReadOptions = new() { PropertyNameCaseInsensitive = true };

    private static readonly Lazy<SitePlanFile> SitePlan = new(() => ReadJson<SitePlanFile>("site-plan.json") ?? new SitePlanFile());
    private static readonly Lazy<GeoFile> Geo = new(() => ReadJson<GeoFile>("geo.json") ?? new GeoFile());

    private static T? ReadJson<T>(string file)
    {
        var path = SeedFiles.Generated(file);
        return File.Exists(path) ? JsonSerializer.Deserialize<T>(File.ReadAllText(path), ReadOptions) : default;
    }

    // ------------------------------------------------------------------
    // Map
    // ------------------------------------------------------------------

    private sealed record Row(
        int Id, string ChildId, string Source, string? PlaceId, string? PlaceLabel, string? Slot, string? TriggerCode,
        string? StrategyCodes, string? Outcome, DateTime Date, double? Lat, double? Lng);

    public async Task<MapDto?> GetMapAsync(string childId, bool establishment = false, CancellationToken ct = default)
    {
        var child = await _db.ChildProfiles.AsNoTracking()
            .Where(c => c.ChildId == childId)
            .Select(c => new { c.ChildId, c.FirstName, c.Sex })
            .FirstOrDefaultAsync(ct);
        if (child is null) return null;

        var childRows = await Rows(Visible(_db.Incidents.AsNoTracking().Where(i => i.ChildId == childId))).ToListAsync(ct);
        // DITEP-wide rows: Excel + live app episodes at a DITEP place.
        var siteRows = await Rows(_db.Incidents.AsNoTracking().Where(i => i.PlaceId != null && i.Source != "FAMILLE")).ToListAsync(ct);

        var site = await BuildSiteAsync(establishment ? siteRows : childRows.Where(r => r.PlaceId != null).ToList(),
            siteRows, establishment ? null : child.FirstName, child.Sex, establishment, ct);
        var geo = await BuildGeoAsync(childId, childRows, ct);
        return new MapDto { Site = site, Geo = geo };
    }

    /// <summary>The driver never sees family notes nor app episodes at home / off site (same rule as <see cref="ChildFacts.VisibleToDriver"/>).</summary>
    private IQueryable<Incident> Visible(IQueryable<Incident> q) =>
        _persona.IsTransport
            ? q.Where(i => i.Source == "EXCEL" || (i.Source == "APP" && (i.PlaceId != null || i.RecordedByRole == "TRANSPORT")))
            : q;

    private static IQueryable<Row> Rows(IQueryable<Incident> q) =>
        q.Select(i => new Row(i.IncidentId, i.ChildId, i.Source, i.PlaceId, i.PlaceLabel, i.Slot, i.TriggerCode,
            i.StrategyCodes, i.Outcome, i.IncidentDate, i.Lat, i.Lng));

    private async Task<SiteMapDto> BuildSiteAsync(List<Row> rows, List<Row> siteRows, string? firstName, string? sex,
        bool establishment, CancellationToken ct)
    {
        var places = await _db.Places.AsNoTracking().ToDictionaryAsync(p => p.PlaceId, ct);
        var plan = SitePlan.Value;

        // Geometry from site-plan.json; any Excel place missing from it falls back to the Places columns.
        var layout = plan.Places.ToList();
        foreach (var p in places.Values.Where(p => layout.All(l => l.Id != p.PlaceId) && p.PlanX is not null))
        {
            layout.Add(new SitePlanPlace
            {
                Id = p.PlaceId, Label = p.Label, LabelSimple = p.LabelSimple, Icon = p.Icon,
                X = p.PlanX ?? 0, Y = p.PlanY ?? 0, W = p.PlanW ?? 0, H = p.PlanH ?? 0,
            });
        }

        var (watchAt, tensionAt) = establishment ? (20, 50) : (1, 3);
        var result = new SiteMapDto { ViewBox = plan.ViewBox };
        foreach (var l in layout)
        {
            places.TryGetValue(l.Id, out var place);
            var here = rows.Where(r => r.PlaceId == l.Id).ToList();
            var total = here.Count;
            var topTrigger = GuidanceService.TopTrigger(here.Select(ToEpisode));
            result.Places.Add(new SitePlaceDto
            {
                Id = l.Id,
                Label = FrenchText.Apostrophes(_vocab.IsExpert ? l.Label : (l.LabelSimple ?? l.Label)),
                Icon = l.Icon ?? place?.Icon,
                X = l.X, Y = l.Y, W = l.W, H = l.H,
                // Outdoor rooms of the plan (cour, transport, sorties) are EXTERIEUR so the UI draws them dashed;
                // the others keep the Excel type_espace.
                Kind = l.Kind == "outdoor" || place?.Outdoor == true ? "EXTERIEUR" : place?.SpaceType ?? "COLLECTIF",
                Total = total,
                Calmed = here.Count(r => r.Outcome == GuidanceService.OutcomeCalmed),
                BrokeOut = here.Count(r => r.Outcome == "PASSAGE_A_LACTE"),
                Level = total >= tensionAt ? "tension" : total >= watchAt ? "watch" : "neutral",
                BySlot = Slots.ToDictionary(s => s, s => here.Count(r => r.Slot == s)),
                TopTrigger = topTrigger is null ? null : Gendered(_vocab.Code(topTrigger, "DECLENCHEUR"), sex),
                Tip = PlaceTip(here, siteRows.Where(r => r.PlaceId == l.Id).ToList(), firstName, sex),
                Characteristics = FrenchText.ApostrophesOrNull(place?.Characteristics),
            });
        }
        return result;
    }

    private static GuidanceService.EpisodeRow ToEpisode(Row r) =>
        new(r.ChildId, r.Source, r.PlaceId, r.Slot, r.TriggerCode, null, r.StrategyCodes, null, r.Outcome, null, r.Date);

    private static CodeDto Gendered(CodeDto code, string? sex)
    {
        code.Label = FrenchText.ForSex(code.Label, sex);
        return code;
    }

    /// <summary>
    /// "The action that worked best there": this child's best strategy in that room, else the DITEP's best one
    /// in that room (most successes, then best rate). Null when nothing ever calmed an episode there.
    /// </summary>
    private string? PlaceTip(List<Row> childHere, List<Row> allHere, string? firstName, string? sex)
    {
        var best = Best(childHere);
        var personal = best is not null && firstName is not null;
        if (best is null)
        {
            best = Best(allHere);
            sex = null;
        }
        if (best is null) return null;

        var (code, tally) = best.Value;
        var entry = _vocab.Find(code, GuidanceService.FamilyStrategy);
        if (entry is null) return null;
        if (_vocab.IsExpert)
            return $"{FrenchText.Capitalize(entry.Label)} · {tally.Helped}/{tally.Tried} · {FrenchText.Percent((double)tally.Helped / tally.Tried)}" +
                   (personal ? $" ({firstName})" : " (DITEP)");
        var what = FrenchText.ForSex(FrenchText.LowerFirst(entry.Simple), sex);
        return personal
            ? $"Ici, ce qui a le mieux aidé {firstName} ({tally.Helped} fois sur {tally.Tried}){FrenchText.Nbsp}: {what}."
            : $"Ici, ce qui aide le plus souvent au DITEP ({tally.Helped} fois sur {tally.Tried}){FrenchText.Nbsp}: {what}.";
    }

    private (string Code, GuidanceService.Tally Tally)? Best(List<Row> rows)
    {
        var stats = GuidanceService.CountStrategies(rows.Select(ToEpisode));
        var best = stats
            .Where(kv => kv.Value.Helped > 0 && _vocab.Find(kv.Key, GuidanceService.FamilyStrategy)?.Polarity != "avoid")
            .OrderByDescending(kv => kv.Value.Helped)
            .ThenByDescending(kv => kv.Value.Rate)
            .ThenBy(kv => kv.Key, StringComparer.Ordinal)
            .Select(kv => (kv.Key, kv.Value))
            .FirstOrDefault();
        return best.Key is null ? null : best;
    }

    private async Task<GeoMapDto> BuildGeoAsync(string childId, List<Row> childRows, CancellationToken ct)
    {
        var geo = Geo.Value;
        var ditep = geo.Ditep ?? new GeoPlace { Label = "DITEP « Les Crêtes »", Lat = 43.1012, Lng = 0.7391 };

        var zones = await _db.Zones.AsNoTracking().Where(z => z.ChildId == childId).OrderBy(z => z.Id).ToListAsync(ct);
        var located = childRows
            .Where(r => r.Lat is not null && r.Lng is not null && (r.Source == "APP" || r.Source == "FAMILLE"))
            .OrderBy(r => r.Date)
            .ToList();

        var points = located.Select(r =>
        {
            var outcome = _vocab.Find(r.Outcome, "EVOLUTION");
            var where = r.PlaceLabel ?? (r.PlaceId is null ? null : _vocab.Label(r.PlaceId, "LIEU"));
            var what = outcome is null ? null : (_vocab.IsExpert ? outcome.Label : outcome.Simple);
            return new GeoPointDto
            {
                EpisodeId = r.Id,
                Lat = r.Lat!.Value,
                Lng = r.Lng!.Value,
                Tone = outcome?.Tone ?? "watch",
                Label = string.Join(" · ", new[] { where, what }.Where(s => !string.IsNullOrWhiteSpace(s))),
                Date = DateOnly.FromDateTime(r.Date),
            };
        }).ToList();

        // Center and bounds: the generated home area for the child it belongs to, else around the DITEP.
        double[] center;
        double[][] bounds;
        if (geo.Home?.ChildId == childId && geo.Center is { Length: 2 } && geo.Bounds is { Length: 2 })
        {
            center = geo.Center;
            bounds = new[] { geo.Bounds[0].ToArray(), geo.Bounds[1].ToArray() };
        }
        else
        {
            center = new[] { ditep.Lng, ditep.Lat };
            bounds = new[] { new[] { ditep.Lng - 0.01, ditep.Lat - 0.007 }, new[] { ditep.Lng + 0.01, ditep.Lat + 0.007 } };
        }
        foreach (var (lat, lng) in zones.Select(z => (z.Lat, z.Lng)).Concat(points.Select(p => (p.Lat, p.Lng))))
        {
            bounds[0][0] = Math.Min(bounds[0][0], lng);
            bounds[0][1] = Math.Min(bounds[0][1], lat);
            bounds[1][0] = Math.Max(bounds[1][0], lng);
            bounds[1][1] = Math.Max(bounds[1][1], lat);
        }

        return new GeoMapDto
        {
            Center = center,
            Bounds = bounds,
            Zones = zones.Select(z => ToDto(z, located)).ToList(),
            Points = points,
            Ditep = new DitepMarkerDto
            {
                Lat = ditep.Lat,
                Lng = ditep.Lng,
                Label = ditep.Label,
                Episodes = childRows.Count(r => r.PlaceId != null || r.Source == "EXCEL"),
            },
            Home = geo.Home?.ChildId == childId
                ? new HomeMarkerDto { Lat = geo.Home.Lat, Lng = geo.Home.Lng, Label = geo.Home.Label }
                : null,
        };
    }

    /// <summary>Episodes logged with GPS inside the zone (with a small margin for GPS imprecision).</summary>
    private static ZoneDto ToDto(Zone z, IEnumerable<Row> located) => new()
    {
        Id = z.Id,
        Label = z.Label,
        Kind = z.Kind,
        Lat = z.Lat,
        Lng = z.Lng,
        RadiusM = z.RadiusM,
        Note = z.Note,
        Source = z.Source,
        Episodes = located.Count(r => DistanceM(z.Lat, z.Lng, r.Lat!.Value, r.Lng!.Value) <= Math.Max(z.RadiusM * 1.5, z.RadiusM + 20)),
    };

    private static double DistanceM(double lat1, double lng1, double lat2, double lng2)
    {
        const double r = 6_371_000;
        double Rad(double d) => d * Math.PI / 180;
        var dLat = Rad(lat2 - lat1);
        var dLng = Rad(lng2 - lng1);
        var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                Math.Cos(Rad(lat1)) * Math.Cos(Rad(lat2)) * Math.Sin(dLng / 2) * Math.Sin(dLng / 2);
        return 2 * r * Math.Asin(Math.Sqrt(a));
    }

    // ------------------------------------------------------------------
    // Zones
    // ------------------------------------------------------------------

    public async Task<ZoneDto> CreateZoneAsync(string childId, ZoneCreateDto request, CancellationToken ct = default)
    {
        var zone = new Zone
        {
            ChildId = childId,
            PersonaId = _persona.PersonaId,
            Label = request.Label.Trim() is var l && l.Length > 150 ? l[..150] : request.Label.Trim(),
            Kind = request.Kind == "stress" ? "stress" : "calm",
            Lat = request.Lat,
            Lng = request.Lng,
            RadiusM = Math.Clamp(request.RadiusM <= 0 ? 80 : request.RadiusM, 10, 2000),
            Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim(),
            Source = request.Source == "auto" ? "auto" : "user",
            CreatedAt = _clock.LiveNow,
        };
        _db.Zones.Add(zone);
        await _db.SaveChangesAsync(ct);

        var located = await Rows(Visible(_db.Incidents.AsNoTracking())
                .Where(i => i.ChildId == childId && i.Lat != null && i.Lng != null && (i.Source == "APP" || i.Source == "FAMILLE")))
            .ToListAsync(ct);
        return ToDto(zone, located);
    }

    public async Task<string?> GetZoneChildIdAsync(int zoneId, CancellationToken ct = default) =>
        await _db.Zones.AsNoTracking().Where(z => z.Id == zoneId).Select(z => z.ChildId).FirstOrDefaultAsync(ct);

    public async Task<ZoneDeleteResult> DeleteZoneAsync(int zoneId, CancellationToken ct = default)
    {
        var zone = await _db.Zones.FirstOrDefaultAsync(z => z.Id == zoneId, ct);
        if (zone is null) return ZoneDeleteResult.NotFound;
        if (zone.Source is not ("user" or "auto")) return ZoneDeleteResult.NotUserZone;
        _db.Zones.Remove(zone);
        await _db.SaveChangesAsync(ct);
        return ZoneDeleteResult.Deleted;
    }

    // ------------------------------------------------------------------
    // Automatic zone proposal (spec §4.3, P1-3)
    // ------------------------------------------------------------------

    /// <summary>"~150 m": episodes this close to the point count as "ici".</summary>
    public const double ProposalRadiusM = 150;
    public const int ProposalMinEpisodes = 2;

    public async Task<ZoneProposalDto?> GetZoneProposalAsync(string childId, double? lat, double? lng, CancellationToken ct = default)
    {
        var located = await Rows(Visible(_db.Incidents.AsNoTracking())
                .Where(i => i.ChildId == childId && i.Lat != null && i.Lng != null && (i.Source == "APP" || i.Source == "FAMILLE")))
            .ToListAsync(ct);
        if (located.Count == 0) return null;

        double pLat, pLng;
        if (lat is double la && lng is double ln)
        {
            (pLat, pLng) = (la, ln);
        }
        else
        {
            var last = located.Where(r => r.Source == "APP").OrderByDescending(r => r.Date).ThenByDescending(r => r.Id).FirstOrDefault();
            if (last is null) return null;
            (pLat, pLng) = (last.Lat!.Value, last.Lng!.Value);
        }

        var zones = await _db.Zones.AsNoTracking().Where(z => z.ChildId == childId).ToListAsync(ct);
        // Already on the map (a calm place included: never propose a difficult place over it).
        if (zones.Any(z => DistanceM(z.Lat, z.Lng, pLat, pLng) <= z.RadiusM)) return null;

        // Episodes already explained by a difficult place (e.g. the taxi stop) are not "ici".
        var stress = zones.Where(z => z.Kind == "stress").ToList();
        var nearby = located
            .Where(r => DistanceM(pLat, pLng, r.Lat!.Value, r.Lng!.Value) <= ProposalRadiusM)
            .Where(r => !stress.Any(z => DistanceM(z.Lat, z.Lng, r.Lat!.Value, r.Lng!.Value) <= z.RadiusM))
            .OrderByDescending(r => r.Date).ThenByDescending(r => r.Id)
            .ToList();
        if (nearby.Count < ProposalMinEpisodes) return null;

        // A circle that does not overlap the zones around it (25–60 m).
        var room = zones.Select(z => DistanceM(z.Lat, z.Lng, pLat, pLng) - z.RadiusM - 5).DefaultIfEmpty(60).Min();
        var radius = Math.Round(Math.Clamp(room, 25, 60));

        var anchor = nearby.OrderBy(r => DistanceM(pLat, pLng, r.Lat!.Value, r.Lng!.Value)).ThenByDescending(r => r.Date).First();
        var place = nearby.Select(r => r.PlaceLabel).FirstOrDefault(l => !string.IsNullOrWhiteSpace(l));
        var evening = nearby.Count(r => r.Slot is "S7" or "S8" or "S9") * 2 > nearby.Count;
        var label = place is null
            ? "Lieu repéré par Relais"
            : FrenchText.Capitalize(place.Trim()) + (evening ? ", le soir" : string.Empty);

        var trigger = GuidanceService.TopTrigger(nearby.Select(ToEpisode));
        var triggerText = trigger is null || trigger == "NON_IDENTIFIE"
            ? null
            : FrenchText.LowerFirst(_vocab.Code(trigger, "DECLENCHEUR").Label);
        // No count here: the zone list counts the episodes inside the circle itself.
        var note = "Plusieurs moments difficiles notés ici" + (triggerText is null ? "." : $", souvent {triggerText}.");

        return new ZoneProposalDto
        {
            Lat = Math.Round(pLat, 6),
            Lng = Math.Round(pLng, 6),
            RadiusM = radius,
            Episodes = nearby.Count,
            Label = FrenchText.Apostrophes(label.Length > 60 ? label[..60] : label),
            Note = FrenchText.Apostrophes(note),
            EpisodeId = anchor.Id,
        };
    }
}
