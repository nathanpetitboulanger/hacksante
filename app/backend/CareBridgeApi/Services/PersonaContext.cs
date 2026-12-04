using CareBridgeApi.Data;
using CareBridgeApi.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Services;

/// <summary>Audience values (data minimisation, spec §3.3).</summary>
public static class Audiences
{
    public const string Parent = "parent";
    public const string Transport = "transport";
    public const string Referent = "referent";
}

/// <summary>Training level values ("Formé·e / Non formé·e", spec §4.9).</summary>
public static class TrainingLevels
{
    public const string Novice = "novice";
    public const string Expert = "expert";
}

/// <summary>
/// The current demo persona, resolved from the <c>X-Persona</c> header by <see cref="PersonaContextMiddleware"/>.
/// Scoped: one per request. On open routes (health, meta, personas, colleague's CRUD) it may be empty.
/// </summary>
public sealed class PersonaContext
{
    public const string HeaderName = "X-Persona";

    public Persona? Persona { get; private set; }
    public bool IsAuthenticated => Persona is not null;
    public string? PersonaId => Persona?.PersonaId;

    /// <summary>parent | transport | referent (null when anonymous).</summary>
    public string? Audience => Persona?.Audience;

    /// <summary>novice | expert: the persona's saved setting, else the persona default, else novice.</summary>
    public string TrainingLevel { get; private set; } = TrainingLevels.Novice;
    public bool IsExpert => TrainingLevel == TrainingLevels.Expert;

    public IReadOnlyList<string> AllowedChildIds { get; private set; } = Array.Empty<string>();

    public bool IsParent => Audience == Audiences.Parent;
    public bool IsTransport => Audience == Audiences.Transport;
    public bool IsReferent => Audience == Audiences.Referent;

    public bool CanSee(string childId) => AllowedChildIds.Contains(childId, StringComparer.OrdinalIgnoreCase);

    /// <summary>Loads the persona, its settings and the children it may see. Returns false when unknown.</summary>
    public async Task<bool> LoadAsync(CareBridgeDbContext db, string personaId, CancellationToken ct = default)
    {
        var persona = await db.Personas.AsNoTracking()
            .FirstOrDefaultAsync(p => p.PersonaId == personaId, ct);
        if (persona is null) return false;

        var settings = await db.PersonaSettings.AsNoTracking()
            .FirstOrDefaultAsync(s => s.PersonaId == persona.PersonaId, ct);

        Persona = persona;
        TrainingLevel = settings?.TrainingLevel ?? persona.TrainingLevel ?? TrainingLevels.Novice;
        AllowedChildIds = await ResolveChildIdsAsync(db, persona, ct);
        return true;
    }

    /// <summary>Explicit ';'-joined list, else (referent) every child whose ReferentId is the persona's StaffId.</summary>
    public static async Task<IReadOnlyList<string>> ResolveChildIdsAsync(CareBridgeDbContext db, Persona persona, CancellationToken ct = default)
    {
        var explicitIds = SplitCodes(persona.ChildIds);
        if (explicitIds.Count > 0) return explicitIds;
        if (persona.Audience == Audiences.Referent && !string.IsNullOrEmpty(persona.StaffId))
        {
            return await db.ChildProfiles.AsNoTracking()
                .Where(c => c.ReferentId == persona.StaffId)
                .OrderBy(c => c.ChildId)
                .Select(c => c.ChildId)
                .ToListAsync(ct);
        }
        return Array.Empty<string>();
    }

    /// <summary>Splits a ';'-joined Excel code list ("A;B;C") into trimmed items.</summary>
    public static List<string> SplitCodes(string? joined) =>
        string.IsNullOrWhiteSpace(joined)
            ? new List<string>()
            : joined.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
}

/// <summary>
/// Reads <c>X-Persona</c> and fills <see cref="PersonaContext"/>. Missing or unknown header → 401 on
/// <c>/api/*</c>, except the open routes below (spec §3.3).
/// </summary>
public sealed class PersonaContextMiddleware
{
    /// <summary>Routes that never need a persona: bootstrap + the colleague's CRUD (kept open for his tooling).</summary>
    public static readonly string[] OpenPrefixes =
    {
        "/api/health", "/api/meta", "/api/personas", "/api/auth/demo-login",
        "/api/childprofiles", "/api/incidents", "/api/supportinstructions", "/api/observations",
        "/api/catalogues", "/api/analytics",
    };

    private readonly RequestDelegate _next;

    public PersonaContextMiddleware(RequestDelegate next) => _next = next;

    public async Task InvokeAsync(HttpContext http, PersonaContext persona, CareBridgeDbContext db)
    {
        var path = http.Request.Path;
        var isApi = path.StartsWithSegments("/api", StringComparison.OrdinalIgnoreCase);
        var isOpen = !isApi || IsOpen(path);

        var header = http.Request.Headers[PersonaContext.HeaderName].ToString().Trim();
        var loaded = header.Length > 0 && await persona.LoadAsync(db, header, http.RequestAborted);

        if (!loaded && !isOpen && !HttpMethods.IsOptions(http.Request.Method))
        {
            var problem = new ProblemDetails
            {
                Status = StatusCodes.Status401Unauthorized,
                Title = "Profil requis",
                Detail = header.Length == 0
                    ? "Choisissez un profil de démonstration (en-tête X-Persona manquant)."
                    : "Ce profil de démonstration n’existe pas.",
                Type = "https://tools.ietf.org/html/rfc9110#section-15.5.2",
            };
            http.Response.StatusCode = StatusCodes.Status401Unauthorized;
            await http.Response.WriteAsJsonAsync(problem, options: null, contentType: "application/problem+json");
            return;
        }

        await _next(http);
    }

    private static bool IsOpen(PathString path) =>
        OpenPrefixes.Any(p => path.StartsWithSegments(p, StringComparison.OrdinalIgnoreCase));
}
