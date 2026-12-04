using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Controllers;

/// <summary>One-tap demo personas (no password, spec §0) and per-persona settings.</summary>
[Route("api")]
public class AuthController : RelaisControllerBase
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly IInsightsService _insights;

    public AuthController(CareBridgeDbContext db, IClock clock, IInsightsService insights)
    {
        _db = db;
        _clock = clock;
        _insights = insights;
    }

    /// <summary>The demo personas (open route).</summary>
    [HttpGet("personas")]
    public async Task<ActionResult<List<PersonaDto>>> Personas(CancellationToken ct)
    {
        var personas = await _db.Personas.AsNoTracking()
            .OrderBy(p => p.SortOrder).ThenBy(p => p.PersonaId)
            .ToListAsync(ct);
        var result = new List<PersonaDto>();
        foreach (var p in personas)
        {
            var childIds = await PersonaContext.ResolveChildIdsAsync(_db, p, ct);
            result.Add(ToDto(p, childIds.Count));
        }
        return Ok(result);
    }

    /// <summary>Starts a demo session: persona, settings, children and the default child (open route).</summary>
    [HttpPost("auth/demo-login")]
    public async Task<ActionResult<SessionDto>> DemoLogin([FromBody] DemoLoginRequest request, CancellationToken ct)
    {
        var persona = await _db.Personas.AsNoTracking()
            .FirstOrDefaultAsync(p => p.PersonaId == request.PersonaId, ct);
        if (persona is null) return NotFoundProblem("Ce profil de démonstration n’existe pas.");

        var childIds = await PersonaContext.ResolveChildIdsAsync(_db, persona, ct);
        var settings = await _db.PersonaSettings.AsNoTracking()
            .FirstOrDefaultAsync(s => s.PersonaId == persona.PersonaId, ct);
        var children = await _insights.GetChildSummariesAsync(childIds, ct);

        var defaultChild = persona.DefaultChildId is { } d && childIds.Contains(d) ? d : childIds.FirstOrDefault();
        return Ok(new SessionDto
        {
            Persona = ToDto(persona, childIds.Count),
            Settings = ToDto(settings, persona),
            Children = children,
            DefaultChildId = defaultChild,
        });
    }

    /// <summary>Saves the current persona's settings (Formé·e / Non formé·e, display, consents).</summary>
    [HttpPut("me/settings")]
    public async Task<ActionResult<SettingsDto>> PutSettings([FromBody] SettingsDto request, CancellationToken ct)
    {
        if (request.TrainingLevel is not (TrainingLevels.Novice or TrainingLevels.Expert))
        {
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Réglage invalide",
                detail: "Le niveau doit être « novice » ou « expert ».");
        }

        var personaId = Persona.PersonaId!;
        var row = await _db.PersonaSettings.FirstOrDefaultAsync(s => s.PersonaId == personaId, ct);
        if (row is null)
        {
            row = new PersonaSettings { PersonaId = personaId };
            _db.PersonaSettings.Add(row);
        }
        row.TrainingLevel = request.TrainingLevel;
        row.LargeText = request.LargeText;
        row.ReducedMotion = request.ReducedMotion;
        row.LegibleFont = request.LegibleFont;
        var consents = request.Consents ?? new ConsentsDto();
        row.ConsentAudio = consents.Audio;
        row.ConsentLocation = consents.Location;
        row.ConsentShareCircle = consents.ShareCircle;
        row.ConsentImageRights = consents.ImageRights;
        row.UpdatedAt = _clock.LiveNow;
        await _db.SaveChangesAsync(ct);

        return Ok(ToDto(row, Persona.Persona!));
    }

    private static PersonaDto ToDto(Persona p, int childCount) => new()
    {
        Id = p.PersonaId,
        FirstName = p.FirstName,
        RoleLabel = p.RoleLabel,
        Tagline = p.Tagline,
        Audience = p.Audience,
        TrainingLevel = p.TrainingLevel,
        AvatarSeed = string.IsNullOrEmpty(p.AvatarSeed) ? p.PersonaId : p.AvatarSeed,
        Phone = p.Phone,
        ChildCount = childCount,
    };

    private static SettingsDto ToDto(PersonaSettings? s, Persona p) => s is null
        ? new SettingsDto { TrainingLevel = p.TrainingLevel ?? TrainingLevels.Novice }
        : new SettingsDto
        {
            TrainingLevel = s.TrainingLevel,
            LargeText = s.LargeText,
            ReducedMotion = s.ReducedMotion,
            LegibleFont = s.LegibleFont,
            Consents = new ConsentsDto
            {
                Audio = s.ConsentAudio,
                Location = s.ConsentLocation,
                ShareCircle = s.ConsentShareCircle,
                ImageRights = s.ConsentImageRights,
            },
        };
}
