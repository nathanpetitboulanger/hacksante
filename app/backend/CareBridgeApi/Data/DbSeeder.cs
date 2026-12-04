using System.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace CareBridgeApi.Data;

/// <summary>
/// Seeds the database from the committed JSON under <c>Seed/</c> the first time the API starts (spec §3.3).
/// Idempotent: only runs when the <c>Codes</c> table is empty. One transaction: a failure leaves the
/// database empty, so the next start seeds again. <c>Seed:ResetOnStart=true</c> is handled before this
/// call (Program.cs deletes and recreates the database file), as is <c>POST /api/demo/reset</c>.
/// Order matters: Excel data first, then generated data that refers to it, then the forum.
/// (The colleague's invented children were removed: the Excel is the only source of children.)
/// </summary>
public static class DbSeeder
{
    public static void SeedIfEmpty(CareBridgeDbContext db, ILogger logger) => SeedIfEmpty(db, logger, demoNow: null);

    /// <param name="demoNow">Demo clock for the generated relative dates (default: <c>demoNow</c> of the seed files, G12).</param>
    public static void SeedIfEmpty(CareBridgeDbContext db, ILogger logger, DateTime? demoNow)
    {
        if (db.Codes.Any())
        {
            logger.LogInformation("Seed: database already seeded, skipping");
            return;
        }

        logger.LogInformation("Seed: seeding from {Dir}", SeedFiles.Root);
        var started = Stopwatch.StartNew();
        var autoDetect = db.ChangeTracker.AutoDetectChangesEnabled;
        db.ChangeTracker.AutoDetectChangesEnabled = false; // insert-only: skip change detection on every Add
        try
        {
            using var tx = db.Database.BeginTransaction();

            ExcelSeeder.Seed(db, SeedFiles.ExcelDir, logger);
            GeneratedSeeder.Seed(db, SeedFiles.GeneratedDir, logger, demoNow);
            db.ChangeTracker.AutoDetectChangesEnabled = autoDetect;
            ForumSeeder.Seed(db, SeedFiles.Root, logger);
            db.SaveChanges();

            tx.Commit();
        }
        finally
        {
            db.ChangeTracker.AutoDetectChangesEnabled = autoDetect;
            db.ChangeTracker.Clear();
        }
        logger.LogInformation("Seed: done in {Ms} ms", started.ElapsedMilliseconds);
    }
}
