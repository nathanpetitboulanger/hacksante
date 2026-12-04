using System.Globalization;
using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace CareBridgeApi.Services;

/// <summary>Section <c>Assistant</c> de la configuration.</summary>
public class AssistantOptions
{
    public const string Section = "Assistant";
    public bool Enabled { get; set; }
    public string BaseUrl { get; set; } = "http://localhost:11434";
    public string Model { get; set; } = "qwen2.5:3b";
    public int TimeoutSeconds { get; set; } = 20;
}

/// <summary>Un tour de conversation: <c>Role</c> = <c>user</c> | <c>assistant</c>.</summary>
public record ChatTurn(string Role, string Text);

/// <summary>Modèle de langue: renvoie le texte de la réponse, ou null en cas d’échec.</summary>
public interface IChatModel
{
    Task<string?> ChatAsync(string system, IReadOnlyList<ChatTurn> turns, CancellationToken ct);

    /// <summary>Fait lire ce prompt au modèle (mis en cache) sans attendre de vraie réponse.</summary>
    Task WarmAsync(string system, CancellationToken ct) =>
        ChatAsync(system, new[] { new ChatTurn("user", "Bonjour") }, ct);

    /// <summary>La réponse morceau par morceau. Par défaut: toute la réponse d’un coup (rien si null).</summary>
    async IAsyncEnumerable<string> StreamAsync(string system, IReadOnlyList<ChatTurn> turns,
        [EnumeratorCancellation] CancellationToken ct)
    {
        var answer = await ChatAsync(system, turns, ct);
        if (!string.IsNullOrEmpty(answer)) yield return answer;
    }
}

/// <summary>Ollama local (<c>/api/chat</c>, sans flux). Toute erreur → null; aucun texte n’est journalisé.</summary>
public sealed class OllamaChatModel : IChatModel
{
    private readonly HttpClient _http;
    private readonly AssistantOptions _options;

    public OllamaChatModel(HttpClient http, IOptions<AssistantOptions> options)
    {
        _http = http;
        _options = options.Value;
    }

    public async Task<string?> ChatAsync(string system, IReadOnlyList<ChatTurn> turns, CancellationToken ct)
    {
        try
        {
            var messages = new List<OllamaMessage> { new("system", system) };
            messages.AddRange(turns.Select(t => new OllamaMessage(t.Role, t.Text)));
            var request = new OllamaRequest(_options.Model, false, "30m", new OllamaOptions(200), messages);
            using var response = await _http.PostAsJsonAsync($"{_options.BaseUrl.TrimEnd('/')}/api/chat", request, ct);
            if (!response.IsSuccessStatusCode) return null;
            var body = await response.Content.ReadFromJsonAsync<OllamaResponse>(cancellationToken: ct);
            return body?.Message?.Content;
        }
        catch (Exception)
        {
            return null;
        }
    }

    /// <summary>Lit le prompt et produit un seul mot: le prompt reste en cache, le modèle est libre aussitôt.</summary>
    public async Task WarmAsync(string system, CancellationToken ct)
    {
        try
        {
            var request = new OllamaRequest(_options.Model, false, "30m", new OllamaOptions(1),
                new List<OllamaMessage> { new("system", system) });
            using var response = await _http.PostAsJsonAsync($"{_options.BaseUrl.TrimEnd('/')}/api/chat", request, ct);
        }
        catch (Exception)
        {
            // Préchauffage au mieux.
        }
    }

    /// <summary>Flux Ollama (<c>stream: true</c>): une ligne JSON par morceau. Les erreurs remontent à l’appelant.</summary>
    public async IAsyncEnumerable<string> StreamAsync(string system, IReadOnlyList<ChatTurn> turns,
        [EnumeratorCancellation] CancellationToken ct)
    {
        var messages = new List<OllamaMessage> { new("system", system) };
        messages.AddRange(turns.Select(t => new OllamaMessage(t.Role, t.Text)));
        var request = new OllamaRequest(_options.Model, true, "30m", new OllamaOptions(200), messages);
        using var message = new HttpRequestMessage(HttpMethod.Post, $"{_options.BaseUrl.TrimEnd('/')}/api/chat")
        {
            Content = JsonContent.Create(request),
        };
        using var response = await _http.SendAsync(message, HttpCompletionOption.ResponseHeadersRead, ct);
        response.EnsureSuccessStatusCode();
        await using var body = await response.Content.ReadAsStreamAsync(ct);
        using var reader = new StreamReader(body);
        while (await reader.ReadLineAsync(ct) is { } line)
        {
            if (line.Length == 0) continue;
            var chunk = JsonSerializer.Deserialize<OllamaChunk>(line);
            if (!string.IsNullOrEmpty(chunk?.Message?.Content)) yield return chunk.Message.Content;
            if (chunk?.Done == true) yield break;
        }
    }

    private sealed record OllamaChunk(
        [property: JsonPropertyName("message")] OllamaMessage? Message,
        [property: JsonPropertyName("done")] bool Done);

    private sealed record OllamaRequest(
        [property: JsonPropertyName("model")] string Model,
        [property: JsonPropertyName("stream")] bool Stream,
        [property: JsonPropertyName("keep_alive")] string KeepAlive,
        [property: JsonPropertyName("options")] OllamaOptions Options,
        [property: JsonPropertyName("messages")] List<OllamaMessage> Messages);

    private sealed record OllamaOptions([property: JsonPropertyName("num_predict")] int NumPredict);

    private sealed record OllamaMessage(
        [property: JsonPropertyName("role")] string Role,
        [property: JsonPropertyName("content")] string Content);

    private sealed record OllamaResponse([property: JsonPropertyName("message")] OllamaMessage? Message);
}

/// <summary>Garde-fous déterministes autour du modèle (danger, « À éviter », longueur).</summary>
public static class HelpGuards
{
    private static readonly string[] DangerStems =
    {
        "sang", "saign", "bless", "frapp", "coup", "respir", "etouff", "tomb", "couteau", "se fait mal",
        "s est fait mal", "inconscien", "convuls", "brul", "avale", "noy",
    };

    private static readonly string[] AvoidStems = { "isol", "enferm", "cri", "pun", "forc", "oblig", "repren", "attach", "conten" };

    /// <summary>Mots qui commencent comme un radical sans en être (« crise » n’est pas « crier »).</summary>
    private static readonly Dictionary<string, string[]> NotThisStem = new() { ["cri"] = new[] { "crise" } };

    /// <summary>Le texte de l’adulte signale-t-il un danger (blessure, souffle, chute…)?</summary>
    public static bool IsDanger(string text)
    {
        var norm = Normalize(text);
        return DangerStems.Any(s => HasStem(norm, s));
    }

    /// <summary>Radicaux de la liste fixe présents dans la consigne « À éviter » de l’enfant.</summary>
    public static IReadOnlyList<string> ActiveAvoidStems(string? avoidText)
    {
        if (string.IsNullOrWhiteSpace(avoidText)) return Array.Empty<string>();
        var norm = Normalize(avoidText);
        return AvoidStems.Where(s => HasStem(norm, s)).ToList();
    }

    /// <summary>La réponse propose-t-elle une chose « À éviter »?</summary>
    public static bool Violates(string reply, IReadOnlyList<string> stems)
    {
        if (stems.Count == 0) return false;
        var norm = Normalize(reply);
        return stems.Any(s => HasStem(norm, s));
    }

    private static readonly Regex SentenceBreak = new(@"(?<=[.!?…][»"")]?)\s+(?=[^\s»""])", RegexOptions.Compiled);
    private static readonly Regex Spaces = new(@"\s+", RegexOptions.Compiled);

    /// <summary>
    /// Retire du tampon les phrases terminées (une phrase l’est quand la suivante commence) et les renvoie,
    /// espaces resserrés. Le reste, peut-être incomplet, reste dans le tampon.
    /// </summary>
    public static List<string> TakeCompleteSentences(StringBuilder buffer)
    {
        var parts = SentenceBreak.Split(Spaces.Replace(buffer.ToString(), " ").TrimStart());
        buffer.Clear().Append(parts[^1]);
        return parts[..^1].Select(p => p.Trim()).Where(p => p.Length > 0).ToList();
    }

    /// <summary>Texte espaces resserrés.</summary>
    public static string Squeeze(string text) => Spaces.Replace(text, " ").Trim();

    /// <summary>Les <paramref name="n"/> premières phrases, espaces resserrés.</summary>
    public static string FirstSentences(string text, int n = 3)
    {
        var clean = Spaces.Replace(text, " ").Trim();
        if (clean.Length == 0) return clean;
        return string.Join(" ", SentenceBreak.Split(clean).Take(n));
    }

    /// <summary>
    /// Minuscules, sans accents, apostrophes et ponctuation en espaces, entouré d’espaces:
    /// « Il s’est BLESSÉ » → « il s est blesse ».
    /// </summary>
    internal static string Normalize(string text)
    {
        var decomposed = text.Replace('’', '\'').Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length + 2).Append(' ');
        foreach (var c in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark) continue;
            if (char.IsLetterOrDigit(c)) sb.Append(char.ToLowerInvariant(c));
            else if (sb[^1] != ' ') sb.Append(' ');
        }
        if (sb[^1] != ' ') sb.Append(' ');
        return sb.ToString();
    }

    /// <summary>Le radical apparaît-il en début de mot (« coup » dans « coups », pas dans « beaucoup »)?</summary>
    private static bool HasStem(string normalized, string stem)
    {
        var needle = " " + stem;
        var excluded = NotThisStem.GetValueOrDefault(stem) ?? Array.Empty<string>();
        for (var i = normalized.IndexOf(needle, StringComparison.Ordinal); i >= 0;
             i = normalized.IndexOf(needle, i + 1, StringComparison.Ordinal))
        {
            var at = i + 1;
            if (!excluded.Any(x => string.CompareOrdinal(normalized, at, x, 0, x.Length) == 0)) return true;
        }
        return false;
    }
}

/// <summary>Ce qu’une conversation gardée demande: prompt, tours, garde-fous et textes de repli.</summary>
public sealed record GuardedChatRequest(
    string System,
    IReadOnlyList<ChatTurn> Turns,
    IReadOnlyList<string> AvoidStems,
    string SafetyText,
    Func<string> Scripted,
    int MaxSentences);

/// <summary>
/// Séquence commune: danger → texte fixe; sinon modèle (si activé) avec délai → réponse vide, en échec
/// ou contraire à « À éviter » → repli scripté; sinon coupée à <c>MaxSentences</c> phrases.
/// </summary>
public sealed class GuardedChat
{
    private readonly IChatModel _model;
    private readonly AssistantOptions _options;

    public GuardedChat(IChatModel model, IOptions<AssistantOptions> options)
    {
        _model = model;
        _options = options.Value;
    }

    public async Task<AssistantReplyDto> RunAsync(GuardedChatRequest request, CancellationToken ct)
    {
        var lastUser = request.Turns.LastOrDefault(t => t.Role == "user")?.Text ?? string.Empty;
        if (HelpGuards.IsDanger(lastUser)) return new AssistantReplyDto { Reply = request.SafetyText, Mode = "safety" };
        if (!_options.Enabled) return Scripted(request);

        string? answer;
        using (var cts = CancellationTokenSource.CreateLinkedTokenSource(ct))
        {
            cts.CancelAfter(TimeSpan.FromSeconds(Math.Max(1, _options.TimeoutSeconds)));
            try { answer = await _model.ChatAsync(request.System, request.Turns, cts.Token); }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
            catch (Exception) { answer = null; }
        }

        if (string.IsNullOrWhiteSpace(answer) || HelpGuards.Violates(answer, request.AvoidStems)) return Scripted(request);
        var reply = HelpGuards.FirstSentences(answer, request.MaxSentences);
        return reply.Length == 0 ? Scripted(request) : new AssistantReplyDto { Reply = reply, Mode = "ai" };
    }

    /// <summary>
    /// Même séquence que <see cref="RunAsync"/>, mais phrase par phrase dès qu’elle est écrite, pour la lire
    /// à voix haute sans attendre la fin. Une phrase contraire à « À éviter » arrête le flux et envoie le repli
    /// scripté avec <c>Replace</c> (la page remplace ce qu’elle a affiché). Rien n’a pu être dit → repli scripté.
    /// </summary>
    public async IAsyncEnumerable<AssistantStreamEvent> StreamAsync(GuardedChatRequest request,
        [EnumeratorCancellation] CancellationToken ct)
    {
        var lastUser = request.Turns.LastOrDefault(t => t.Role == "user")?.Text ?? string.Empty;
        if (HelpGuards.IsDanger(lastUser))
        {
            yield return new AssistantStreamEvent(request.SafetyText, "safety", false);
            yield break;
        }
        if (!_options.Enabled)
        {
            yield return new AssistantStreamEvent(request.Scripted(), "scripted", false);
            yield break;
        }

        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(TimeSpan.FromSeconds(Math.Max(1, _options.TimeoutSeconds)));
        var buffer = new StringBuilder();
        var sent = 0;
        var failed = false;
        await using (var chunks = _model.StreamAsync(request.System, request.Turns, cts.Token).GetAsyncEnumerator(cts.Token))
        {
            while (sent < request.MaxSentences)
            {
                bool more;
                try { more = await chunks.MoveNextAsync(); }
                catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
                catch (Exception) { more = false; failed = true; }
                if (!more) break;

                buffer.Append(chunks.Current);
                foreach (var sentence in HelpGuards.TakeCompleteSentences(buffer))
                {
                    if (HelpGuards.Violates(sentence, request.AvoidStems))
                    {
                        yield return new AssistantStreamEvent(request.Scripted(), "scripted", sent > 0);
                        yield break;
                    }
                    yield return new AssistantStreamEvent(sentence, "ai", false);
                    if (++sent == request.MaxSentences) break;
                }
            }
        }

        // La fin du texte (sans espace après le point) n’est une phrase sûre que si le modèle a fini normalement.
        var rest = HelpGuards.Squeeze(buffer.ToString());
        if (!failed && sent < request.MaxSentences && rest.Length > 0)
        {
            if (HelpGuards.Violates(rest, request.AvoidStems))
            {
                yield return new AssistantStreamEvent(request.Scripted(), "scripted", sent > 0);
                yield break;
            }
            yield return new AssistantStreamEvent(rest, "ai", false);
            sent++;
        }
        if (sent == 0) yield return new AssistantStreamEvent(request.Scripted(), "scripted", false);
    }

    private static readonly TimeSpan PrimeLimit = TimeSpan.FromSeconds(90);

    /// <summary>
    /// Lance en arrière-plan (sans attendre) un court échange avec ce prompt système: sur CPU, lire un prompt
    /// neuf prend ~20 s, ensuite Ollama le garde en cache. Ne fait rien si l’assistant est désactivé.
    /// </summary>
    public void Prime(string system)
    {
        if (!_options.Enabled) return;
        var model = _model;
        _ = Task.Run(async () =>
        {
            try
            {
                using var cts = new CancellationTokenSource(PrimeLimit);
                await model.WarmAsync(system, cts.Token);
            }
            catch (Exception)
            {
                // Ollama absent ou lent: le premier message attendra ou passera en réponse scriptée.
            }
        });
    }

    private static AssistantReplyDto Scripted(GuardedChatRequest request) =>
        new() { Reply = request.Scripted(), Mode = "scripted" };
}

/// <summary>Une phrase du flux. <c>Replace</c>: remplacer tout ce qui a été affiché pour cette réponse.</summary>
public sealed record AssistantStreamEvent(string Text, string Mode, bool Replace);

/// <summary>Assistant d’aide: fait patienter et guide l’adulte en attendant un accompagnateur humain.</summary>
public interface IHelpAssistant
{
    string Greeting(int notifiedCount);
    /// <summary>Prépare le modèle au prompt de cette conversation (arrière-plan, n’attend pas la réponse).</summary>
    Task PrimeAsync(string childId, CancellationToken ct);
    Task<AssistantReplyDto> ReplyAsync(string childId, IReadOnlyList<ChatTurn> turns, CancellationToken ct);
    /// <summary>La même réponse, phrase par phrase.</summary>
    IAsyncEnumerable<AssistantStreamEvent> StreamAsync(string childId, IReadOnlyList<ChatTurn> turns, CancellationToken ct);
}

public class HelpAssistant : IHelpAssistant
{
    public const string SafetyText =
        "Si quelqu’un est blessé ou en danger, appelez le 15, le 17 ou le 112 : les numéros sont en bas de l’écran. Restez près de lui et parlez-lui calmement. Un accompagnateur est prévenu.";
    private const string GreetingNotified =
        "Je suis l’assistant de Relais, une intelligence artificielle. Un accompagnateur est prévenu et va vous rappeler. Que se passe-t-il ?";
    private const string GreetingNobody =
        "Je suis l’assistant de Relais, une intelligence artificielle. Je n’ai pu prévenir personne : utilisez le bouton d’appel ou les numéros d’urgence. Que se passe-t-il ?";
    private const string DefaultSay = "Parlez-lui calmement, avec des phrases courtes.";
    private const string Waiting = "Je reste avec vous en attendant l’accompagnateur.";

    private readonly IBriefService _brief;
    private readonly CareBridgeDbContext _db;
    private readonly GuardedChat _chat;

    public HelpAssistant(IBriefService brief, CareBridgeDbContext db, GuardedChat chat)
    {
        _brief = brief;
        _db = db;
        _chat = chat;
    }

    public static string GreetingFor(int notifiedCount) => notifiedCount > 0 ? GreetingNotified : GreetingNobody;

    public string Greeting(int notifiedCount) => GreetingFor(notifiedCount);

    public async Task PrimeAsync(string childId, CancellationToken ct)
    {
        var (brief, firstName) = await LoadAsync(childId, ct);
        _chat.Prime(SystemPrompt(brief, firstName));
    }

    public async Task<AssistantReplyDto> ReplyAsync(string childId, IReadOnlyList<ChatTurn> turns, CancellationToken ct) =>
        await _chat.RunAsync(await RequestAsync(childId, turns, ct), ct);

    public async IAsyncEnumerable<AssistantStreamEvent> StreamAsync(string childId, IReadOnlyList<ChatTurn> turns,
        [EnumeratorCancellation] CancellationToken ct)
    {
        var request = await RequestAsync(childId, turns, ct);
        await foreach (var e in _chat.StreamAsync(request, ct)) yield return e;
    }

    private async Task<GuardedChatRequest> RequestAsync(string childId, IReadOnlyList<ChatTurn> turns, CancellationToken ct)
    {
        var (brief, firstName) = await LoadAsync(childId, ct);
        var avoid = brief?.Items.FirstOrDefault(i => i.Key == "avoid")?.Text;
        return new GuardedChatRequest(
            SystemPrompt(brief, firstName),
            turns,
            HelpGuards.ActiveAvoidStems(avoid),
            SafetyText,
            () => ScriptedReply(brief),
            MaxSentences: 3);
    }

    /// <summary>Résumé du demandeur (persona courante) et prénom de l’enfant.</summary>
    private async Task<(BriefDto? Brief, string FirstName)> LoadAsync(string childId, CancellationToken ct)
    {
        var brief = await _brief.GetBriefAsync(childId, ct);
        var firstName = await _db.ChildProfiles.AsNoTracking()
            .Where(c => c.ChildId == childId).Select(c => c.FirstName).FirstOrDefaultAsync(ct);
        return (brief, string.IsNullOrWhiteSpace(firstName) ? "l’enfant" : firstName);
    }

    internal static string ScriptedReply(BriefDto? brief)
    {
        var parts = new List<string> { Sentence(brief?.SayThis) ?? DefaultSay };
        var helps = brief?.Items.FirstOrDefault(i => i.Key == "helps")?.Text;
        if (!string.IsNullOrWhiteSpace(helps)) parts.Add(Sentence(HelpGuards.FirstSentences(helps, 1))!);
        parts.Add(Waiting);
        return string.Join(" ", parts);
    }

    /// <summary>Texte nettoyé qui finit par une ponctuation (null si vide).</summary>
    private static string? Sentence(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return null;
        var t = text.Trim();
        return ".!?…»\"".Contains(t[^1]) ? t : t + ".";
    }

    internal static string SystemPrompt(BriefDto? brief, string firstName)
    {
        var sb = new StringBuilder();
        sb.AppendLine($"Tu es l’assistant de Relais, une intelligence artificielle. Tu réponds à un adulte seul avec {firstName}, un enfant en crise.");
        sb.AppendLine("Tu fais patienter et tu guides en attendant un accompagnateur humain, déjà prévenu.");
        sb.AppendLine($"Tu parles toujours à l’adulte, jamais à {firstName}.");
        if (brief is not null)
        {
            sb.AppendLine();
            sb.AppendLine($"Ce que l’adulte sait de {firstName} :");
            foreach (var item in brief.Items) sb.AppendLine($"- {item.Title} : {item.Text}");
            if (!string.IsNullOrWhiteSpace(brief.SayThis)) sb.AppendLine($"- À lui dire (phrase que l’adulte peut dire à {firstName}) : {brief.SayThis}");
            if (!string.IsNullOrWhiteSpace(brief.Vigilance)) sb.AppendLine($"- Vigilance : {brief.Vigilance}");
        }
        sb.AppendLine();
        sb.AppendLine("Règles :");
        sb.AppendLine("- Vouvoie l’adulte : dis « vous », jamais « tu ». Réponds en français simple.");
        sb.AppendLine("- Au plus 3 phrases courtes.");
        sb.AppendLine("- Ne fais aucun diagnostic.");
        sb.AppendLine("- Ne décide pas à la place de l’adulte : propose, c’est lui qui choisit.");
        sb.AppendLine("- Si on te demande qui tu es, dis « je suis une IA ».");
        sb.AppendLine("- En cas de danger, dis d’appeler le 15, le 17 ou le 112 : les numéros sont en bas de l’écran.");
        sb.AppendLine("- Ne dis jamais que tu appelles les secours ou quelqu’un : tu ne le peux pas.");
        sb.AppendLine("- Ne propose jamais ce qui est dans « À éviter ».");
        sb.Append($"Exemple de réponse : « Restez près de lui et parlez doucement. Vous pouvez lui dire : {brief?.SayThis ?? "« Je suis là. »"} L’accompagnateur va vous rappeler. »");
        return sb.ToString();
    }
}

/// <summary>Au démarrage, une courte requête charge le modèle en mémoire (évite ~18 s au premier message).</summary>
public sealed class AssistantWarmup : BackgroundService
{
    private static readonly TimeSpan Limit = TimeSpan.FromSeconds(90);
    private readonly IChatModel _model;
    private readonly AssistantOptions _options;

    public AssistantWarmup(IChatModel model, IOptions<AssistantOptions> options)
    {
        _model = model;
        _options = options.Value;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!_options.Enabled) return;
        await Task.Yield();   // ne retarde pas le démarrage
        try
        {
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
            cts.CancelAfter(Limit);
            await _model.ChatAsync("Réponds « ok ».", new[] { new ChatTurn("user", "Bonjour") }, cts.Token);
        }
        catch (Exception)
        {
            // Ollama absent ou lent: l’assistant passera en réponses scriptées.
        }
    }
}
