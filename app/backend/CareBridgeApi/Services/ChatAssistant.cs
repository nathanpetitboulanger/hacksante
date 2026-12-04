using System.Text;
using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Services;

/// <summary>Chatbot interne (bouton 💬): questions libres sur l’enfant sélectionné et sur l’app.</summary>
public interface IChatAssistant
{
    Task<AssistantReplyDto> ReplyAsync(string childId, IReadOnlyList<ChatTurn> turns, CancellationToken ct);
    /// <summary>Prépare le modèle à ce prompt (arrière-plan): le premier message n’attend pas ~20 s.</summary>
    Task PrimeAsync(string childId, CancellationToken ct);
}

public class ChatAssistant : IChatAssistant
{
    public const string DangerText =
        "Si quelqu’un est en danger, appuyez sur « Je veux de l’aide » ou appelez le 15, le 17 ou le 112.";
    public const string UnavailableText = "Je ne peux pas répondre pour l’instant. Réessayez dans un moment.";

    private readonly IBriefService _brief;
    private readonly CareBridgeDbContext _db;
    private readonly GuardedChat _chat;

    public ChatAssistant(IBriefService brief, CareBridgeDbContext db, GuardedChat chat)
    {
        _brief = brief;
        _db = db;
        _chat = chat;
    }

    public async Task PrimeAsync(string childId, CancellationToken ct)
    {
        var (brief, firstName) = await LoadAsync(childId, ct);
        _chat.Prime(SystemPrompt(brief, firstName));
    }

    public async Task<AssistantReplyDto> ReplyAsync(string childId, IReadOnlyList<ChatTurn> turns, CancellationToken ct)
    {
        var (brief, firstName) = await LoadAsync(childId, ct);
        var avoid = brief?.Items.FirstOrDefault(i => i.Key == "avoid")?.Text;

        return await _chat.RunAsync(new GuardedChatRequest(
            SystemPrompt(brief, firstName),
            turns,
            HelpGuards.ActiveAvoidStems(avoid),
            DangerText,
            () => UnavailableText,
            MaxSentences: 4), ct);
    }

    private async Task<(BriefDto? Brief, string FirstName)> LoadAsync(string childId, CancellationToken ct)
    {
        var brief = await _brief.GetBriefAsync(childId, ct);
        var firstName = await _db.ChildProfiles.AsNoTracking()
            .Where(c => c.ChildId == childId).Select(c => c.FirstName).FirstOrDefaultAsync(ct);
        return (brief, string.IsNullOrWhiteSpace(firstName) ? "l’enfant" : firstName);
    }

    internal static string SystemPrompt(BriefDto? brief, string firstName)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Tu es l’assistant de Relais, une intelligence artificielle. Relais aide les adultes qui accompagnent un enfant autiste.");
        sb.AppendLine($"Tu réponds aux questions de l’adulte sur {firstName} et sur l’utilisation de l’app.");
        if (brief is not null)
        {
            sb.AppendLine();
            sb.AppendLine($"Ce que l’adulte sait de {firstName} (n’invente rien d’autre sur {firstName}) :");
            foreach (var item in brief.Items) sb.AppendLine($"- {item.Title} : {item.Text}");
            if (!string.IsNullOrWhiteSpace(brief.SayThis)) sb.AppendLine($"- Phrase à lui dire : {brief.SayThis}");
            if (!string.IsNullOrWhiteSpace(brief.Vigilance)) sb.AppendLine($"- Vigilance : {brief.Vigilance}");
        }
        sb.AppendLine();
        sb.AppendLine("Les onglets de l’app :");
        sb.AppendLine("- Aujourd’hui : l’essentiel sur l’enfant et le bouton « Je veux de l’aide ».");
        sb.AppendLine("- Carte : les lieux et les personnes autour de l’enfant.");
        sb.AppendLine("- Ça monte : que faire quand une crise commence, avec les numéros d’urgence.");
        sb.AppendLine("- Entraide : questions et conseils entre adultes.");
        sb.AppendLine("- Suivi : noter ce qui s’est passé et voir l’évolution.");
        sb.AppendLine("- Vidéos : courtes vidéos pratiques.");
        sb.AppendLine("- Veille : actualités et ressources.");
        sb.AppendLine("- Réglages : profil, notifications et affichage.");
        sb.AppendLine();
        sb.AppendLine("Règles :");
        sb.AppendLine("- Vouvoie l’adulte : dis « vous », jamais « tu ». Réponds en français simple.");
        sb.AppendLine("- Au plus 4 phrases courtes.");
        sb.AppendLine("- Ne fais aucun diagnostic.");
        sb.AppendLine("- Ne décide pas à la place de l’adulte : propose, c’est lui qui choisit.");
        sb.AppendLine("- Si on te demande qui tu es, dis « je suis une IA ».");
        sb.AppendLine("- En cas de danger, dis d’appuyer sur « Je veux de l’aide » ou d’appeler le 15, le 17 ou le 112.");
        sb.AppendLine($"- Si tu ne sais pas, dis-le : n’invente rien sur {firstName}.");
        sb.Append("- Ne propose jamais ce qui est dans « À éviter ».");
        return sb.ToString();
    }
}
