using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Services;

/// <summary>
/// Maps <see cref="NotImplementedException"/> (thrown by service stubs) to a 501 ProblemDetails,
/// so controllers can stay in their final form while services are being filled.
/// </summary>
public sealed class NotImplementedExceptionHandler : IExceptionHandler
{
    private readonly IProblemDetailsService _problems;

    public NotImplementedExceptionHandler(IProblemDetailsService problems) => _problems = problems;

    public async ValueTask<bool> TryHandleAsync(HttpContext http, Exception exception, CancellationToken ct)
    {
        if (exception is not NotImplementedException) return false;
        http.Response.StatusCode = StatusCodes.Status501NotImplemented;
        return await _problems.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = http,
            Exception = exception,
            ProblemDetails = new ProblemDetails
            {
                Status = StatusCodes.Status501NotImplemented,
                Title = "Pas encore disponible",
                Detail = "Cette fonction arrive bientôt.",
            },
        });
    }
}
