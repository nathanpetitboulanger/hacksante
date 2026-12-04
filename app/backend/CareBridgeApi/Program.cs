using System.Text.Encodings.Web;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using CareBridgeApi.Data;
using CareBridgeApi.Services;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

// ----- Services -----
builder.Services.AddRouting(o => o.LowercaseUrls = true);
builder.Services.AddControllers()
    .AddJsonOptions(o =>
    {
        // camelCase properties (ASP.NET default), dictionary keys as-is, enums as strings,
        // nulls omitted (TS optional fields). DateOnly / TimeOnly are supported natively in .NET 8.
        o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
        o.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
        // Keep French text readable (é, «, NBSP) instead of \uXXXX escapes; responses are JSON, never inlined in HTML.
        o.JsonSerializerOptions.Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping;
    });
builder.Services.AddProblemDetails();
// gzip / brotli for the Angular bundles, index.html and API JSON (framework default MIME list).
builder.Services.AddResponseCompression();
builder.Services.AddExceptionHandler<NotImplementedExceptionHandler>();

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "Relais API", Version = "v1" });
    // Two DTO families share class names (colleague's DTOs vs the Relais contract).
    c.CustomSchemaIds(t => (t.Namespace == "CareBridgeApi.DTOs" ? "Legacy" : "") + SchemaName(t));
    c.MapType<DateOnly>(() => new OpenApiSchema { Type = "string", Format = "date" });
    c.MapType<TimeOnly>(() => new OpenApiSchema { Type = "string", Format = "time" });
    // "Authorize" with a persona id (nadia, karim, valerie) to call the persona routes from Swagger UI.
    c.AddSecurityDefinition("persona", new OpenApiSecurityScheme
    {
        Type = SecuritySchemeType.ApiKey,
        In = ParameterLocation.Header,
        Name = PersonaContext.HeaderName,
        Description = "Demo persona id: nadia, karim or valerie",
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        [new OpenApiSecurityScheme { Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "persona" } }]
            = Array.Empty<string>(),
    });
});

// EF Core DbContext (SQLite file, created on first start)
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
                       ?? "Data Source=data/relais-app.db";
builder.Services.AddDbContext<CareBridgeDbContext>(options => options.UseSqlite(connectionString));

// Relais services
builder.Services.AddSingleton<IClock, DemoClock>();
builder.Services.AddSingleton<VocabCatalog>();
builder.Services.AddScoped<PersonaContext>();
builder.Services.AddScoped<Vocab>();
builder.Services.AddScoped<IInsightsService, InsightsService>();
builder.Services.AddScoped<IBriefService, BriefService>();
builder.Services.AddScoped<IDayService, DayService>();
builder.Services.AddScoped<IGuidanceService, GuidanceService>();
builder.Services.AddScoped<IMapService, MapService>();
builder.Services.AddScoped<ICrisisService, CrisisService>();
builder.Services.AddScoped<IForumService, ForumService>();
builder.Services.AddScoped<ITeamService, TeamService>();
builder.Services.AddScoped<IReviewService, ReviewService>();
var vapid = VapidKeys.Load(builder.Configuration,
    Path.GetDirectoryName(Path.GetFullPath(new SqliteConnectionStringBuilder(connectionString).DataSource))!);
builder.Services.AddSingleton(new VapidPublicKey(vapid.PublicKey));
builder.Services.AddSingleton<IPushSender>(new WebPushSender(vapid));
builder.Services.AddScoped<IHelpRequestService, HelpRequestService>();
// Assistant d’aide: Ollama local; désactivé → réponses scriptées, sans appel au modèle.
builder.Services.Configure<AssistantOptions>(builder.Configuration.GetSection(AssistantOptions.Section));
builder.Services.AddHttpClient<IChatModel, OllamaChatModel>();
builder.Services.AddTransient<GuardedChat>();
builder.Services.AddScoped<IHelpAssistant, HelpAssistant>();
builder.Services.AddScoped<IChatAssistant, ChatAssistant>();
if (builder.Configuration.GetValue($"{AssistantOptions.Section}:Enabled", false))
    builder.Services.AddHostedService<AssistantWarmup>();

// CORS for the Angular dev server
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
                    ?? new[] { "http://localhost:4200" };
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

var app = builder.Build();

// ----- Database: create data/ dir, optional reset, create schema, seed once -----
using (var scope = app.Services.CreateScope())
{
    var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("Startup");
    var dataSource = new SqliteConnectionStringBuilder(connectionString).DataSource;
    var dir = Path.GetDirectoryName(Path.GetFullPath(dataSource));
    if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);

    var db = scope.ServiceProvider.GetRequiredService<CareBridgeDbContext>();
    if (app.Configuration.GetValue("Seed:ResetOnStart", false))
    {
        logger.LogWarning("Seed:ResetOnStart=true: deleting {DataSource}", dataSource);
        db.Database.EnsureDeleted();
    }
    db.Database.EnsureCreated();
    SchemaPatch.Apply(db);
    DbSeeder.SeedIfEmpty(db, logger);
    logger.LogInformation("Relais API ready: database {DataSource}, demo clock {Now:yyyy-MM-ddTHH:mm}",
        dataSource, scope.ServiceProvider.GetRequiredService<IClock>().Now);
}

// ----- Pipeline -----
app.UseResponseCompression();
app.UseExceptionHandler();
app.UseStatusCodePages();

// Swagger in every environment (the jury and the colleague use it)
app.UseSwagger();
app.UseSwaggerUI(o => o.DocumentTitle = "Relais API");

// Angular emits content-hashed names (main-KITKGUBZ.js, media/…-XZSBT77D.woff2): cache them for a year.
// index.html (also served for deep links) is revalidated so a redeploy is picked up at once.
var hashedAsset = new Regex(@"-[A-Z0-9]{8}\.[a-z0-9]+$", RegexOptions.Compiled);
var staticFileOptions = new StaticFileOptions
{
    OnPrepareResponse = ctx => ctx.Context.Response.Headers.CacheControl =
        hashedAsset.IsMatch(ctx.File.Name) ? "public, max-age=31536000, immutable" : "no-cache",
};
app.UseDefaultFiles();
app.UseStaticFiles(staticFileOptions);
app.UseCors();
app.UseMiddleware<PersonaContextMiddleware>();

app.MapControllers();
// Unknown /api routes are a 404 ProblemDetails, never the SPA page.
app.MapFallback("/api/{**rest}", () => Results.Problem(statusCode: StatusCodes.Status404NotFound,
    title: "Introuvable", detail: "Cette adresse d'API n'existe pas."));
// Angular client-side routes (/aujourdhui, /carte…) → index.html from wwwroot
app.MapFallbackToFile("index.html", staticFileOptions);

app.Run();

static string SchemaName(Type t) =>
    t.IsGenericType
        ? t.Name[..t.Name.IndexOf('`')] + "Of" + string.Concat(t.GetGenericArguments().Select(SchemaName))
        : t.Name;
