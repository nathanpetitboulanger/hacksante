using CareBridgeApi.Contracts;
using CareBridgeApi.Data;

namespace CareBridgeApi.Services;

/// <summary>
/// Tip builder (spec §4.6 "Tips"): the first rule that applies.
/// (1) now is within 90 min before a slot at level tension; (2) a "tension" event today or yesterday;
/// (3) tomorrow is not a DITEP day; (4) the child's best strategy with its evidence.
/// Reachable from other services through <see cref="IDayService.GetTipAsync"/>.
/// </summary>
public sealed class TipService
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;

    public TipService(CareBridgeDbContext db, IClock clock, Vocab vocab, PersonaContext persona)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _persona = persona;
    }

    private const string Anticipation = "STR_ANTICIPATION_VISUELLE";

    /// <param name="slots">The scored slots of <paramref name="date"/> (from <see cref="DayScorer"/>).</param>
    public async Task<TipDto> BuildAsync(ChildFacts f, DateOnly date, IReadOnlyList<DaySlotDto> slots, CancellationToken ct = default)
    {
        var global = await GlobalStrategyStats.GetAsync(_db, ct);
        var ranked = f.RankedHelps(_vocab);
        var top = Pick(f, ranked, global, null);

        // (1) within 90 minutes before a sensitive slot (only for the demo clock's today)
        if (date == _clock.Today)
        {
            var now = TimeOnly.FromDateTime(_clock.Now);
            var soon = slots.FirstOrDefault(s => s.Level == "tension"
                                                 && TimeOnly.TryParse(s.Start, out var start)
                                                 && now < start && now >= start.AddMinutes(-90));
            if (soon is not null && top is not null)
            {
                return new TipDto
                {
                    Text = $"{Fr.SlotNoun(soon.Slot)} est souvent un moment sensible pour {f.FirstName}. {top.Value.Action}",
                    Why = Fr.EndSentence(string.Join(". ", soon.Reasons.Take(1).Append(top.Value.Why))),
                    Icon = _vocab.Find(soon.Slot, "CRENEAU")?.Icon ?? "clock",
                    ActionCode = top.Value.Code,
                };
            }
        }

        // (2) a tension event today or yesterday
        var ev = f.VisibleEvents(_persona)
            .Where(e => (e.Date == date || e.Date == date.AddDays(-1)) && ChildFacts.EventTone(e, _vocab) == "tension")
            .OrderByDescending(e => e.Date)
            .FirstOrDefault();
        if (ev is not null)
        {
            var forEvent = Pick(f, ranked, global, EventTags(ev.Type)) ?? top;
            var label = Fr.Gender(_vocab.Find(ev.Type, "TYPE_EVENEMENT")?.Simple ?? ev.Type, f.Sex);
            var when = ev.Date == date ? "aujourd’hui" : "hier";
            if (forEvent is not null)
            {
                return new TipDto
                {
                    Text = $"{label} {when}. {forEvent.Value.Action}",
                    Why = forEvent.Value.Why,
                    Icon = _vocab.Find(ev.Type, "TYPE_EVENEMENT")?.Icon ?? "calendar",
                    ActionCode = forEvent.Value.Code,
                };
            }
        }

        // (3) tomorrow is not a DITEP day
        var tomorrow = date.AddDays(1);
        if (!f.IsDitepDay(tomorrow) && top is not null)
        {
            var (_, reason, _) = f.DayStatus(tomorrow);
            var anticipationInTop3 = ranked.Take(3).Any(r => r.Code == Anticipation);
            var pick = anticipationInTop3 ? Pick(f, ranked, global, null, Anticipation) ?? top : top;
            var text = anticipationInTop3
                ? $"Demain, pas de DITEP. Gardez les repères : {Fr.LowerFirst(pick.Value.Action)}"
                : $"Demain, pas de DITEP. {pick.Value.Action}";
            var why = reason is null || f.DayStatus(tomorrow).Status == "OUVERT"
                ? pick.Value.Why
                : $"Demain : {Fr.LowerFirst(reason)}. {pick.Value.Why}";
            return new TipDto { Text = text, Why = why, Icon = "calendar-heart", ActionCode = pick.Value.Code };
        }

        // (4) the child's best strategy
        if (top is not null)
            return new TipDto { Text = top.Value.Action, Why = top.Value.Why, Icon = top.Value.Icon, ActionCode = top.Value.Code };

        return new TipDto
        {
            Text = "Une chose à la fois. Parlez peu, voix basse et lente.",
            Why = "Conseil général, en attendant d’en savoir plus.",
            Icon = "heart-handshake",
        };
    }

    private readonly record struct Choice(string Code, string Action, string Why, string Icon);

    /// <summary>
    /// Best action for the child: the first ranked strategy (optionally matching one of <paramref name="tags"/>,
    /// or exactly <paramref name="code"/>); falls back to the best strategy establishment-wide.
    /// </summary>
    private Choice? Pick(ChildFacts f, List<(string Code, ChildFacts.StrategyStat Stat, bool FromFile)> ranked,
        Dictionary<string, ChildFacts.StrategyStat> global, IReadOnlyCollection<string>? tags, string? code = null)
    {
        foreach (var r in ranked)
        {
            if (code is not null && r.Code != code) continue;
            var e = _vocab.Find(r.Code, "DESESCALADE");
            if (e?.Action is null) continue;
            if (tags is not null && !e.Tags.Any(tags.Contains)) continue;
            var why = r.Stat.Tried > 0
                ? $"A aidé {f.FirstName} {Fr.Ratio(r.Stat.Helped, r.Stat.Tried, _vocab.IsExpert)}." +
                  (r.FromFile ? " Noté dans son plan de crise." : "")
                : "Noté dans son plan de crise.";
            return new Choice(r.Code, Action(f, e), why, e.Icon ?? "sparkles");
        }
        if (tags is not null || code is not null) return null;

        var best = global.Values
            .Where(s => s.Tried >= GlobalStrategyStats.MinTried && _vocab.Find(s.Code, "DESESCALADE") is { Polarity: "do", Action: not null })
            .Where(s => !f.FileAvoid.Contains(s.Code))
            .OrderByDescending(s => s.Rate).ThenByDescending(s => s.Tried)
            .FirstOrDefault();
        if (best is null) return null;
        var ge = _vocab.Find(best.Code, "DESESCALADE")!;
        return new Choice(best.Code, Action(f, ge),
            $"Aide dans {Math.Round(best.Rate * 100)} % des situations au DITEP ({best.Helped} sur {best.Tried}).",
            ge.Icon ?? "sparkles");
    }

    private string Action(ChildFacts f, VocabEntry e) =>
        Fr.EndSentence(Fr.Gender(Fr.Fill(e.Action ?? e.Simple, f.FirstName, f.Referent?.FirstName), f.Sex));

    /// <summary>Strategy tags that fit an event (same tag vocabulary as the guidance engine).</summary>
    private static IReadOnlyCollection<string> EventTags(string type) => type switch
    {
        "ABSENCE_REFERENT_EDUCATIF" or "ABSENCES_EQUIPE" => new[] { "relay", "predictability" },
        "VISITE_PARENTALE_ANNULEE" or "VISITE_PARENTALE_DIFFICILE" or "AUDIENCE_JUGE_ENFANTS" => new[] { "validation", "presence" },
        "TRAVAUX_BRUIT" => new[] { "sensory", "space" },
        "CONFLIT_ENTRE_PAIRS_DOCUMENTE" => new[] { "space", "distance" },
        _ => new[] { "predictability", "explain" },
    };
}
