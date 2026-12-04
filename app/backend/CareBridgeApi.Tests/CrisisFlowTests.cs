using System.Net;

namespace CareBridgeApi.Tests;

/// <summary>B4: « Veille » crisis session create → ack → end → journal (spec §4.4, §4.6).</summary>
public class CrisisFlowTests : IClassFixture<RelaisFactory>
{
    private readonly HttpClient _nadia;

    public CrisisFlowTests(RelaisFactory factory) => _nadia = factory.ClientAs("nadia");

    [Fact]
    public async Task Detector_session_ends_in_an_APP_episode()
    {
        var appBefore = (await _nadia.GetApiAsync("/children/J067/episodes?source=APP")).EnsureOk().J.Items().Count();
        var totalBefore = (await _nadia.GetApiAsync("/children/J067/insights")).EnsureOk().J["kpis"].Int("episodes");

        var session = (await _nadia.PostApiAsync("/children/J067/crisis-sessions",
            new { source = "detector", simulate = "benign" })).EnsureOk().J;
        var id = session.Int("id");
        var notified = session["notified"].Items().Select(c => c.Str("name")).ToList();
        Assert.Contains("Valérie", notified);
        Assert.DoesNotContain("Nadia", notified);
        Assert.True(session.Int("ackDeadlineSeconds") > 0);

        var ack = (await _nadia.PostApiAsync($"/crisis-sessions/{id}/ack")).EnsureOk().J;
        Assert.NotNull(ack["acknowledgedAt"]);
        Assert.Equal(HttpStatusCode.Conflict, (await _nadia.PostApiAsync($"/crisis-sessions/{id}/escalate")).Status);

        var analysis = (await _nadia.PostApiAsync($"/crisis-sessions/{id}/end")).EnsureOk().J;
        Assert.Equal(8, analysis["transcript"].Items().Count());
        var draft = analysis["draft"]!;
        Assert.Equal("DEC_SOIR_COUCHER", draft.Str("triggerCode"));

        var episode = (await _nadia.PostApiAsync($"/crisis-sessions/{id}/journal", draft.DeepClone())).EnsureOk().J;
        Assert.Equal("APP", episode.Str("source"));

        var appAfter = (await _nadia.GetApiAsync("/children/J067/episodes?source=APP")).EnsureOk().J.Items().ToList();
        Assert.Equal(appBefore + 1, appAfter.Count);
        Assert.Contains(appAfter, e => e.Int("id") == episode.Int("id"));
        var totalAfter = (await _nadia.GetApiAsync("/children/J067/insights")).EnsureOk().J["kpis"].Int("episodes");
        Assert.Equal(totalBefore + 1, totalAfter);

        // Journaling twice returns the same episode.
        var again = (await _nadia.PostApiAsync($"/crisis-sessions/{id}/journal", draft.DeepClone())).EnsureOk().J;
        Assert.Equal(episode.Int("id"), again.Int("id"));
        Assert.Equal(appBefore + 1, (await _nadia.GetApiAsync("/children/J067/episodes?source=APP")).EnsureOk().J.Items().Count());

        // An ended session cannot be acknowledged again.
        Assert.Equal(HttpStatusCode.Conflict, (await _nadia.PostApiAsync($"/crisis-sessions/{id}/ack")).Status);
    }

    [Fact]
    public async Task Escalation_without_feedback_calls_the_right_person()
    {
        var severe = (await _nadia.PostApiAsync("/children/J067/crisis-sessions",
            new { source = "manual", simulate = "severe" })).EnsureOk().J;
        Assert.Equal("severe", severe.Str("severity"));
        var esc = (await _nadia.PostApiAsync($"/crisis-sessions/{severe.Int("id")}/escalate")).EnsureOk().J;
        Assert.Equal("Mamie Jo", esc["calling"].Str("name"));
        (await _nadia.PostApiAsync($"/crisis-sessions/{severe.Int("id")}/end")).EnsureOk();
    }
}
