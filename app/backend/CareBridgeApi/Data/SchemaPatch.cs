using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Data;

/// <summary>
/// Idempotent schema patch: <c>EnsureCreated</c> does not touch an existing database, so tables and columns
/// added after a database was first created are added here (safe to run on every start).
/// </summary>
public static class SchemaPatch
{
    private static readonly string[] Phones = { "nadia|06 00 00 00 05", "valerie|06 00 00 00 01", "karim|06 00 00 00 06" };

    public static void Apply(CareBridgeDbContext db)
    {
        db.Database.ExecuteSqlRaw("""
            CREATE TABLE IF NOT EXISTS "HelpRequests" (
                "Id" INTEGER NOT NULL CONSTRAINT "PK_HelpRequests" PRIMARY KEY AUTOINCREMENT,
                "ChildId" TEXT NOT NULL,
                "PersonaId" TEXT NOT NULL,
                "Status" TEXT NOT NULL,
                "SeenByPersonaId" TEXT NULL,
                "CreatedAt" TEXT NOT NULL,
                "SeenAt" TEXT NULL,
                "ClosedAt" TEXT NULL
            )
            """);
        db.Database.ExecuteSqlRaw("""
            CREATE TABLE IF NOT EXISTS "PushEndpoints" (
                "Id" INTEGER NOT NULL CONSTRAINT "PK_PushEndpoints" PRIMARY KEY AUTOINCREMENT,
                "PersonaId" TEXT NOT NULL,
                "Endpoint" TEXT NOT NULL,
                "P256dh" TEXT NOT NULL,
                "Auth" TEXT NOT NULL,
                "CreatedAt" TEXT NOT NULL
            )
            """);
        db.Database.ExecuteSqlRaw("""CREATE UNIQUE INDEX IF NOT EXISTS "IX_PushEndpoints_Endpoint" ON "PushEndpoints" ("Endpoint")""");

        var hasPhone = db.Database
            .SqlQueryRaw<int>("""SELECT COUNT(*) AS "Value" FROM pragma_table_info('Personas') WHERE name = 'Phone'""")
            .AsEnumerable().Single() > 0;
        if (!hasPhone) db.Database.ExecuteSqlRaw("""ALTER TABLE "Personas" ADD COLUMN "Phone" TEXT NULL""");

        foreach (var entry in Phones)
        {
            var parts = entry.Split('|');
            db.Database.ExecuteSql($"""UPDATE "Personas" SET "Phone" = {parts[1]} WHERE "PersonaId" = {parts[0]} AND ("Phone" IS NULL OR "Phone" = '')""");
        }
    }
}
