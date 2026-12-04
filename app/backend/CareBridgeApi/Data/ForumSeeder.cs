using Microsoft.Extensions.Logging;

namespace CareBridgeApi.Data;

/// <summary>
/// Builds the forum from the Excel incidents and staff plus <c>Seed/generated/forum-extra.json</c>
/// (spec §5.7). Runs after the Excel and generated seeders. STUB: implemented by task B4.
/// </summary>
public static class ForumSeeder
{
    public static void Seed(CareBridgeDbContext db, string seedRoot, ILogger logger)
    {
        logger.LogWarning("ForumSeeder: not implemented yet (task B4), nothing seeded from {Dir}", seedRoot);
    }
}
