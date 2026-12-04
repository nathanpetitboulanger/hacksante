using Microsoft.Extensions.Logging;

namespace CareBridgeApi.Data;

/// <summary>
/// Seeds the database from the committed JSON under <c>Seed/</c> the first time the API starts.
/// Idempotent: only runs when the <c>Codes</c> table is empty (spec §3.3).
/// Order matters: Excel data first, then generated data that refers to it, then the forum.
/// (The colleague's invented children were removed: the Excel is the only source of children.)
/// </summary>
public static class DbSeeder
{
    public static void SeedIfEmpty(CareBridgeDbContext db, ILogger logger)
    {
        if (db.Codes.Any())
        {
            logger.LogInformation("Seed: database already seeded, skipping");
            return;
        }

        var started = System.Diagnostics.Stopwatch.StartNew();
        using var tx = db.Database.BeginTransaction();

        ExcelSeeder.Seed(db, SeedFiles.ExcelDir, logger);
        GeneratedSeeder.Seed(db, SeedFiles.GeneratedDir, logger);
        ForumSeeder.Seed(db, SeedFiles.Root, logger);

        tx.Commit();
        db.ChangeTracker.Clear();
        logger.LogInformation("Seed: done in {Ms} ms", started.ElapsedMilliseconds);
    }
}
