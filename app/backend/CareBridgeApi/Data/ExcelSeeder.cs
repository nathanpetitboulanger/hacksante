using Microsoft.Extensions.Logging;

namespace CareBridgeApi.Data;

/// <summary>
/// Loads <c>Seed/excel/*.json</c> (one file per workbook sheet, French column names, text values)
/// into the typed tables (spec §5.2, §5.3). STUB: implemented by task B1.
/// </summary>
public static class ExcelSeeder
{
    public static void Seed(CareBridgeDbContext db, string excelDir, ILogger logger)
    {
        logger.LogWarning("ExcelSeeder: not implemented yet (task B1), nothing seeded from {Dir}", excelDir);
    }
}
