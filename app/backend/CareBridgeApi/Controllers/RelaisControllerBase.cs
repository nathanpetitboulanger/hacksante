using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>
/// Base for the Relais API controllers (spec §3.4): JSON, French ProblemDetails, persona access checks.
/// The <see cref="PersonaContextMiddleware"/> already returned 401 when the persona is missing.
/// </summary>
[ApiController]
[Produces("application/json")]
public abstract class RelaisControllerBase : ControllerBase
{
    protected PersonaContext Persona => HttpContext.RequestServices.GetRequiredService<PersonaContext>();

    /// <summary>403 when the current persona may not see this child, else null.</summary>
    protected ActionResult? ForbidChild(string childId) =>
        Persona.CanSee(childId)
            ? null
            : Problem(statusCode: StatusCodes.Status403Forbidden, title: "Accès refusé",
                detail: "Ce profil n'a pas accès à cet enfant.");

    protected ObjectResult NotFoundProblem(string detail) =>
        Problem(statusCode: StatusCodes.Status404NotFound, title: "Introuvable", detail: detail);

    /// <summary>501 for endpoints that are not implemented yet.</summary>
    protected ObjectResult NotYet() =>
        Problem(statusCode: StatusCodes.Status501NotImplemented, title: "Pas encore disponible",
            detail: "Cette fonction arrive bientôt.");
}
