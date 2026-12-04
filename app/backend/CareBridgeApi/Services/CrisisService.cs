using CareBridgeApi.Contracts;
using CareBridgeApi.Data;

namespace CareBridgeApi.Services;

/// <summary>
/// Veille: mocked crisis sessions (state machine, mock analysis from crisis-script.json, journal → incident)
/// and the child's circle of contacts (spec §4.4). Owner: task B4.
/// </summary>
public interface ICrisisService
{
    Task<CrisisSessionDto> StartAsync(string childId, CrisisSessionCreateDto request, CancellationToken ct = default);

    /// <summary>Child of a session (for the access check), null when unknown.</summary>
    Task<string?> GetSessionChildIdAsync(int sessionId, CancellationToken ct = default);

    /// <summary>"Je gère". Null when the session does not exist.</summary>
    Task<CrisisAckDto?> AcknowledgeAsync(int sessionId, CancellationToken ct = default);

    /// <summary>No feedback after the delay: ring the first circle contact (mock).</summary>
    Task<CrisisEscalationDto?> EscalateAsync(int sessionId, CancellationToken ct = default);

    /// <summary>"C'est redescendu": transcript, summary and journal draft.</summary>
    Task<CrisisAnalysisDto?> EndAsync(int sessionId, CancellationToken ct = default);

    /// <summary>Human-validated draft → Incident (Source = APP).</summary>
    Task<EpisodeDto?> SaveJournalAsync(int sessionId, EpisodeDraftDto draft, CancellationToken ct = default);

    Task<List<ContactDto>> GetCircleAsync(string childId, CancellationToken ct = default);

    Task<List<ContactDto>> SaveCircleAsync(string childId, List<ContactDto> contacts, CancellationToken ct = default);
}

public class CrisisService : ICrisisService
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;
    private readonly IConfiguration _config;

    public CrisisService(CareBridgeDbContext db, IClock clock, Vocab vocab, PersonaContext persona, IConfiguration config)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _persona = persona;
        _config = config;
    }

    /// <summary>"Je gère" countdown: <c>Demo:AckSeconds</c> (default 20; real product: 180).</summary>
    protected int AckSeconds => _config.GetValue("Demo:AckSeconds", 20);

    public Task<CrisisSessionDto> StartAsync(string childId, CrisisSessionCreateDto request, CancellationToken ct = default) =>
        throw new NotImplementedException("B4: start crisis session");

    public Task<string?> GetSessionChildIdAsync(int sessionId, CancellationToken ct = default) =>
        throw new NotImplementedException("B4: session lookup");

    public Task<CrisisAckDto?> AcknowledgeAsync(int sessionId, CancellationToken ct = default) =>
        throw new NotImplementedException("B4: acknowledge");

    public Task<CrisisEscalationDto?> EscalateAsync(int sessionId, CancellationToken ct = default) =>
        throw new NotImplementedException("B4: escalate");

    public Task<CrisisAnalysisDto?> EndAsync(int sessionId, CancellationToken ct = default) =>
        throw new NotImplementedException("B4: end");

    public Task<EpisodeDto?> SaveJournalAsync(int sessionId, EpisodeDraftDto draft, CancellationToken ct = default) =>
        throw new NotImplementedException("B4: journal");

    public Task<List<ContactDto>> GetCircleAsync(string childId, CancellationToken ct = default) =>
        Task.FromResult(new List<ContactDto>()); // B4

    public Task<List<ContactDto>> SaveCircleAsync(string childId, List<ContactDto> contacts, CancellationToken ct = default) =>
        throw new NotImplementedException("B4: save circle");
}
