using CareBridgeApi.Contracts;
using CareBridgeApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace CareBridgeApi.Controllers;

/// <summary>Chatbot interne (bouton 💬). Rien n’est stocké ni journalisé.</summary>
[Route("api")]
public class ChatController : RelaisControllerBase
{
    private readonly IChatAssistant _assistant;

    public ChatController(IChatAssistant assistant) => _assistant = assistant;

    [HttpPost("children/{id}/chat")]
    public async Task<ActionResult<AssistantReplyDto>> Chat(string id, [FromBody] HelpMessagesRequest body, CancellationToken ct)
    {
        if (ForbidChild(id) is { } denied) return denied;
        if (body.ToTurns() is not { } turns)
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Conversation invalide",
                detail: HelpMessagesRequest.InvalidDetail);
        return Ok(await _assistant.ReplyAsync(id, turns, ct));
    }
}
