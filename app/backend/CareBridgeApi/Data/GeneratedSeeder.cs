using Microsoft.Extensions.Logging;

namespace CareBridgeApi.Data;

/// <summary>
/// Loads <c>Seed/generated/*.json</c> (personas, circle, zones, family episodes, memory, settings)
/// and computes the evening feedback history (spec §5.6). STUB: implemented by task B1.
/// </summary>
public static class GeneratedSeeder
{
    public static void Seed(CareBridgeDbContext db, string generatedDir, ILogger logger)
    {
        logger.LogWarning("GeneratedSeeder: not implemented yet (task B1), nothing seeded from {Dir}", generatedDir);
    }
}
