namespace CareBridgeApi.Data;

/// <summary>
/// Locates the committed seed JSON (<c>Seed/excel</c>, <c>Seed/generated</c>).
/// The csproj copies <c>Seed/**/*.json</c> to the build/publish output, so the files sit next to
/// the assembly; when running from the project directory they are also found there.
/// </summary>
public static class SeedFiles
{
    public static string Root { get; } = ResolveRoot();
    public static string ExcelDir => Path.Combine(Root, "excel");
    public static string GeneratedDir => Path.Combine(Root, "generated");

    public static string Excel(string fileName) => Path.Combine(ExcelDir, fileName);
    public static string Generated(string fileName) => Path.Combine(GeneratedDir, fileName);

    private static string ResolveRoot()
    {
        var candidates = new[]
        {
            Path.Combine(AppContext.BaseDirectory, "Seed"),
            Path.Combine(Directory.GetCurrentDirectory(), "Seed"),
        };
        return candidates.FirstOrDefault(Directory.Exists) ?? candidates[0];
    }
}
