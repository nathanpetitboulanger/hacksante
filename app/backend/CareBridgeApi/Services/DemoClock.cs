using System.Diagnostics;
using System.Globalization;

namespace CareBridgeApi.Services;

/// <summary>
/// The app's notion of "now" (spec §3.3). No service uses <c>DateTime.Now</c> for business logic.
/// </summary>
public interface IClock
{
    /// <summary>Fixed demo instant from <c>Demo:Now</c> (default 2026-06-30T18:30:00, naive Europe/Paris time).</summary>
    DateTime Now { get; }

    /// <summary>Date part of <see cref="Now"/>.</summary>
    DateOnly Today { get; }

    /// <summary>
    /// Timestamp for records created live during the demo: <see cref="Now"/> + real time elapsed since startup,
    /// so that they sort after the seeded ones.
    /// </summary>
    DateTime LiveNow { get; }
}

public sealed class DemoClock : IClock
{
    public const string DefaultNow = "2026-06-30T18:30:00";

    private readonly Stopwatch _sinceStartup = Stopwatch.StartNew();

    public DemoClock(IConfiguration config)
    {
        var raw = config["Demo:Now"];
        Now = DateTime.TryParse(string.IsNullOrWhiteSpace(raw) ? DefaultNow : raw,
                CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed)
            ? DateTime.SpecifyKind(parsed, DateTimeKind.Unspecified)
            : DateTime.Parse(DefaultNow, CultureInfo.InvariantCulture);
    }

    public DateTime Now { get; }
    public DateOnly Today => DateOnly.FromDateTime(Now);
    public DateTime LiveNow => Now + _sinceStartup.Elapsed;
}
