using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;

namespace CareBridgeApi.Services;

/// <summary>"Les 5 choses à savoir" (spec §4.5). Owner: task B2.</summary>
public interface IBriefService
{
    /// <summary>Brief for the current persona's audience; null when the child does not exist.</summary>
    Task<BriefDto?> GetBriefAsync(string childId, CancellationToken ct = default);
}

/// <summary>
/// Deterministic templates over the Excel file and every episode (DITEP + home), in a fixed order:
/// triggers, signs, what helps, what to avoid, right now. The driver gets items 2–4 and who to call only.
/// </summary>
public class BriefService : IBriefService
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;

    public BriefService(CareBridgeDbContext db, IClock clock, Vocab vocab, PersonaContext persona)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _persona = persona;
    }

    public async Task<BriefDto?> GetBriefAsync(string childId, CancellationToken ct = default)
    {
        var f = (await ChildFacts.LoadAsync(_db, _clock, childId, ct))?.For(_persona);
        if (f is null) return null;
        var transport = _persona.IsTransport;
        var expert = _vocab.IsExpert;
        var past = f.Episodes.Where(e => e.IncidentDate <= _clock.LiveNow).ToList();

        var items = new List<BriefItemDto>();
        if (!transport && TriggerItem(f, past, expert) is { } t) items.Add(t);
        items.Add(SignsItem(f, past, expert));
        var ranked = f.RankedHelps(_vocab);
        items.Add(HelpsItem(f, ranked, expert));
        items.Add(AvoidItem(f, past, expert));
        if (!transport) items.Add(NowItem(f, past));
        // Expert labels are lowercase Excel `libelle` ("mutisme et repli"): items start with a capital.
        foreach (var item in items) item.Text = FrenchText.Capitalize(item.Text);

        var top = ranked.Select(r => _vocab.Find(r.Code, "DESESCALADE")).FirstOrDefault(e => !string.IsNullOrEmpty(e?.Say));
        var words = InsightsService.InTheirWords(f).FirstOrDefault();
        var selfHarm = past.Any(e => e.ViolenceType == ChildFacts.SelfHarmType);

        var dto = new BriefDto
        {
            GeneratedAt = _clock.Now,
            BasedOn = new BriefBasedOnDto
            {
                Episodes = past.Count,
                Feedbacks = f.Feedbacks.Count,
                FileUpdatedOn = f.Child.FileUpdatedOn,
            },
            Items = items,
            SayThis = top is null ? null : Fr.Gender(Fr.Fill(top.Say!, f.FirstName, f.Referent?.FirstName), f.Sex),
            InTheirWords = transport || words is null ? null : Quote(words),
            Vigilance = selfHarm ? InsightsService.SelfHarmNote(f) : null,
            WhoToCall = f.WhoToCall(_persona, _vocab),
        };
        var words_ = items.Sum(i => WordCount(i.Title) + WordCount(i.Text))
                     + WordCount(dto.SayThis) + WordCount(dto.InTheirWords) + WordCount(dto.Vigilance);
        dto.ReadSeconds = Math.Max(20, (int)Math.Ceiling(words_ / 3.0 / 10.0) * 10); // ~180 words per minute
        return dto;
    }

    private static int WordCount(string? s) =>
        string.IsNullOrWhiteSpace(s) ? 0 : s.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length;

    /// <summary>Wraps the child's words in « » unless the Excel already did.</summary>
    private static string Quote(string s)
    {
        s = s.Trim();
        return s.StartsWith('«') ? s : $"« {s} »";
    }

    // 1. Ce qui le met en difficulté -------------------------------------------------

    private BriefItemDto? TriggerItem(ChildFacts f, List<Incident> past, bool expert)
    {
        var observed = past
            .Where(e => !string.IsNullOrEmpty(e.TriggerCode) && e.TriggerCode != ChildFacts.Unidentified)
            .GroupBy(e => e.TriggerCode!)
            .OrderByDescending(g => g.Count()).ThenBy(g => f.FileTriggers.Contains(g.Key) ? 1 : 0).ThenBy(g => g.Key)
            .ToList();
        var title = expert ? "Déclencheur principal" : $"Ce qui {Pronouns.For(f.Sex).Object} met en difficulté";
        var fileLabels = f.FileTriggers.Select(c => Fr.LowerFirst(f.GLabel(_vocab, c, "DECLENCHEUR"))).ToList();
        var fileLine = fileLabels.Count == 0 ? "Son dossier ne note aucun déclencheur." : $"Son dossier note : {string.Join(", ", fileLabels)}.";

        if (observed.Count == 0)
        {
            if (f.FileTriggers.Count == 0) return null;
            var code = f.FileTriggers.First();
            return new BriefItemDto
            {
                Key = "triggers",
                Title = title,
                Text = $"{Fr.TriggerClause(code, f.GLabel(_vocab, code, "DECLENCHEUR"), f.Sex)}. C’est noté dans son dossier.",
                Evidence = $"Aucun épisode avec un déclencheur identifié. {fileLine}",
                Icon = _vocab.Find(code, "DECLENCHEUR")?.Icon ?? "zap",
                Tone = "watch",
            };
        }

        var top = observed[0];
        var n = top.Count();
        var isNew = !f.FileTriggers.Contains(top.Key);
        var clause = Fr.TriggerClause(top.Key, f.GLabel(_vocab, top.Key, "DECLENCHEUR"), f.Sex);
        var text = $"{clause} ({Fr.Plural(n, "épisode")}). " +
                   (isNew ? "Ce n’est pas encore noté dans son dossier." : "C’est noté dans son dossier.");
        var dates = top.OrderByDescending(e => e.IncidentDate).Take(3).Select(e => Fr.Date(ChildFacts.DateOf(e), _clock.Today.Year));
        var others = observed.Skip(1).Take(2).Select(g => $"{Fr.LowerFirst(f.GLabel(_vocab, g.Key, "DECLENCHEUR"))} ({g.Count()})").ToList();
        var evidence = $"{Fr.Plural(n, "épisode")} sur {past.Count} {(n == 1 ? "a" : "ont")} commencé ainsi, dont le {string.Join(", le ", dates)}. " +
                       (others.Count > 0 ? $"Ensuite : {string.Join(", ", others)}. " : "") + fileLine;
        return new BriefItemDto
        {
            Key = "triggers",
            Title = title,
            Text = text,
            Evidence = evidence,
            Icon = _vocab.Find(top.Key, "DECLENCHEUR")?.Icon ?? "zap",
            Tone = isNew ? "accent" : "watch",
            IsNew = isNew,
        };
    }

    // 2. Les premiers signes ----------------------------------------------------------

    private BriefItemDto SignsItem(ChildFacts f, List<Incident> past, bool expert)
    {
        var observed = past.SelectMany(e => ChildFacts.Codes(e.SignCodes).Distinct())
            .GroupBy(x => x).OrderByDescending(g => g.Count()).ThenBy(g => g.Key)
            .Select(g => (Code: g.Key, Count: g.Count())).ToList();
        var codes = observed.Take(2).Select(o => o.Code).ToList();
        foreach (var c in f.FileSigns) if (codes.Count < 2 && !codes.Contains(c)) codes.Add(c);

        string text;
        if (codes.Count == 0) text = "Pas encore de signe noté. Fiez-vous à ce que vous voyez.";
        else
        {
            var first = Fr.EndSentence(f.GLabel(_vocab, codes[0], "SIGNE_PRECURSEUR"));
            text = codes.Count == 1
                ? first
                : $"{first} Parfois {Fr.LowerFirst(Fr.Core(f.GLabel(_vocab, codes[1], "SIGNE_PRECURSEUR")))}.";
        }

        var parts = codes.Select(c =>
        {
            var n = observed.FirstOrDefault(o => o.Code == c).Count;
            var where = f.FileSigns.Contains(c) ? "noté dans son dossier" : "pas encore dans son dossier";
            return $"« {f.GLabel(_vocab, c, "SIGNE_PRECURSEUR")} » : vu dans {Fr.Plural(n, "épisode")}, {where}.";
        }).ToList();
        var delays = past.Where(e => e.SignsToActMinutes is not null).Select(e => e.SignsToActMinutes!.Value).OrderBy(x => x).ToList();
        if (delays.Count >= 3)
            parts.Add($"En général, environ {delays[delays.Count / 2]} minutes entre les premiers signes et la crise : c’est le moment d’agir.");

        return new BriefItemDto
        {
            Key = "signs",
            Title = expert ? "Signes précurseurs" : "Les premiers signes",
            Text = text,
            Evidence = string.Join(" ", parts),
            Icon = codes.Count > 0 ? _vocab.Find(codes[0], "SIGNE_PRECURSEUR")?.Icon ?? "eye" : "eye",
            Tone = "watch",
        };
    }

    // 3. Ce qui l'apaise --------------------------------------------------------------

    private BriefItemDto HelpsItem(ChildFacts f, List<(string Code, ChildFacts.StrategyStat Stat, bool FromFile)> ranked, bool expert)
    {
        var picks = ranked.Take(2).ToList();
        var phrases = new List<string>();
        for (var k = 0; k < picks.Count; k++)
        {
            var (code, stat, fromFile) = picks[k];
            var phrase = Fr.StrategyInfinitive(code, _vocab.Find(code, "DESESCALADE")?.Simple ?? code, f.Sex);
            var count = stat.Tried > 0
                ? $" ({Fr.Ratio(stat.Helped, stat.Tried, expert, shortForm: k > 0)})"
                : fromFile ? " (noté dans son dossier)" : "";
            phrases.Add($"{phrase}{count}.");
        }
        var text = phrases.Count == 0 ? "On cherche encore ce qui l’apaise. Restez calme et près de lui." : string.Join(" ", phrases);
        text = Fr.Gender(text, f.Sex);

        var evidence = string.Join(" ", picks.Select(p =>
        {
            var label = f.GLabel(_vocab, p.Code, "DESESCALADE");
            var tried = p.Stat.Tried > 0
                ? $"a aidé {Fr.Ratio(p.Stat.Helped, p.Stat.Tried, expert)}, {WhereTried(f, p.Code)}"
                : "pas encore essayé dans les épisodes";
            return $"« {label} » : {tried}{(p.FromFile ? ", noté dans son dossier" : "")}.";
        }));
        return new BriefItemDto
        {
            Key = "helps",
            Title = expert ? "Stratégies efficaces" : $"Ce qui l’apaise",
            Text = text,
            Evidence = evidence.Length > 0 ? evidence : "Pas encore assez d’épisodes pour le dire.",
            Icon = picks.Count > 0 ? _vocab.Find(picks[0].Code, "DESESCALADE")?.Icon ?? "heart-handshake" : "heart-handshake",
            Tone = "calm",
        };
    }

    /// <summary>
    /// Where the counted tries happened, from the episodes this audience sees: the driver's figures only hold DITEP
    /// episodes, so his brief must not say « à la maison ».
    /// </summary>
    private static string WhereTried(ChildFacts f, string code)
    {
        var tried = f.Episodes.Where(e => ChildFacts.Codes(e.StrategyCodes).Contains(code)).ToList();
        var atDitep = tried.Any(ChildFacts.AtDitep);
        var offSite = tried.Any(e => !ChildFacts.AtDitep(e));
        return atDitep && offSite ? "au DITEP et à la maison" : offSite ? "à la maison" : "au DITEP";
    }

    // 4. À éviter ---------------------------------------------------------------------

    private BriefItemDto AvoidItem(ChildFacts f, List<Incident> past, bool expert)
    {
        var stats = ChildFacts.StrategyStats(past);
        var codes = new List<(string Code, string Why)>();
        foreach (var c in f.FileAvoid)
            codes.Add((c, "noté dans son dossier" + (stats.TryGetValue(c, out var s0) && s0.Tried > 0 ? $", n’a pas aidé ({Fr.Ratio(s0.Helped, s0.Tried, expert)})" : "")));
        foreach (var s in stats.Values.Where(s => s.Tried >= 2 && s.Helped == 0).OrderByDescending(s => s.Tried))
            if (codes.All(x => x.Code != s.Code)) codes.Add((s.Code, $"essayé {Fr.Plural(s.Tried, "fois", "fois")}, sans effet"));
        foreach (var s in stats.Values.Where(s => s.Helped == 0 && _vocab.Find(s.Code, "DESESCALADE")?.Polarity == "avoid")
                     .OrderByDescending(s => s.Tried).ThenBy(s => s.Code))
            if (codes.All(x => x.Code != s.Code)) codes.Add((s.Code, $"{Pronouns.For(f.Sex).Subject} a mal réagi ({Fr.Ratio(0, s.Tried, expert)})"));

        var picks = codes.Take(2).ToList();
        if (picks.Count < 2)
        {
            // general "avoid" codes with the lowest establishment-wide success
            foreach (var e in _vocab.Family("DESESCALADE").Where(e => e.Polarity == "avoid").OrderBy(e => e.Code))
                if (picks.Count < 2 && picks.All(x => x.Code != e.Code)) picks.Add((e.Code, "conseil général"));
        }

        var sentences = picks.Select(p =>
        {
            var e = _vocab.Find(p.Code, "DESESCALADE");
            var sentence = e?.Polarity == "avoid" && e.Action is not null
                ? e.Action
                : $"Évitez : {Fr.LowerFirst(Fr.Core(e?.Simple ?? p.Code))}.";
            return Fr.EndSentence(Fr.Gender(sentence, f.Sex));
        });
        return new BriefItemDto
        {
            Key = "avoid",
            Title = expert ? "À éviter" : "À éviter",
            Text = string.Join(" ", sentences),
            Evidence = string.Join(" ", picks.Select(p => $"« {f.GLabel(_vocab, p.Code, "DESESCALADE")} » : {p.Why}.")),
            Icon = "ban",
            Tone = "tension",
        };
    }

    // 5. En ce moment -----------------------------------------------------------------

    private BriefItemDto NowItem(ChildFacts f, List<Incident> past)
    {
        var today = _clock.Today;
        // At the DITEP only: the journal, plus app episodes noted in one of its places (never home ones).
        var ditep = past.Where(e => e.Source == "EXCEL" || (e.Source != "FAMILLE" && ChildFacts.AtDitep(e))).ToList();

        // Window: the current month when it is well under way, else the last 30 days.
        DateOnly from;
        string windowLabel;
        DateOnly prevFrom, prevTo;
        string prevLabel;
        if (today.Day >= 15)
        {
            from = new DateOnly(today.Year, today.Month, 1);
            windowLabel = $"en {Fr.MonthName(today.Month)}";
            prevFrom = from.AddMonths(-1);
            prevTo = from.AddDays(-1);
            prevLabel = $"en {Fr.MonthName(prevFrom.Month)}";
        }
        else
        {
            from = today.AddDays(-29);
            windowLabel = "ces 30 derniers jours";
            prevFrom = from.AddDays(-30);
            prevTo = from.AddDays(-1);
            prevLabel = "les 30 jours d’avant";
        }

        var window = ditep.Where(e => ChildFacts.DateOf(e) >= from && ChildFacts.DateOf(e) <= today).ToList();
        var previous = ditep.Count(e => ChildFacts.DateOf(e) >= prevFrom && ChildFacts.DateOf(e) <= prevTo);

        var parts = new List<string>();
        if (window.Count == 0) parts.Add($"Aucun épisode au DITEP {windowLabel}.");
        else
        {
            var slot = window.GroupBy(ChildFacts.SlotOf)
                .OrderByDescending(g => g.Count()).ThenByDescending(g => ditep.Count(e => ChildFacts.SlotOf(e) == g.Key)).ThenBy(g => g.Key)
                .First().Key;
            var place = window.Where(ChildFacts.AtDitep).GroupBy(e => e.PlaceId!)
                .OrderByDescending(g => g.Count()).ThenByDescending(g => ditep.Count(e => e.PlaceId == g.Key)).ThenBy(g => g.Key)
                .Select(g => g.Key).FirstOrDefault();
            var placePhrase = place is null ? "" : " " + Fr.LowerFirst(_vocab.Find(place, "LIEU")?.Simple ?? place);
            parts.Add($"{Fr.Plural(window.Count, "épisode")} au DITEP {windowLabel}, surtout {Fr.SlotWhen(slot)}{placePhrase}.");
        }

        var todays = past.Where(e => ChildFacts.DateOf(e) == today).OrderBy(e => e.IncidentDate).ToList();
        string tone = "neutral";
        if (todays.Count == 1) parts.Add($"Aujourd’hui : {TodayPhrase(f, todays[0])}.");
        else if (todays.Count > 1)
            parts.Add($"Aujourd’hui : {todays.Count} moments difficiles, le dernier à {Fr.Time(todays[^1].IncidentDate)}.");
        if (todays.Count > 0)
            tone = todays.Any(e => !ChildFacts.IsCalmed(e)) ? "tension" : "watch";

        var todayEvents = f.VisibleEvents(_persona).Where(e => e.Date == today && (e.ChildId == f.Id || e.Scope != "INDIVIDUEL"))
            .Select(e => Fr.Gender(_vocab.Find(e.Type, "TYPE_EVENEMENT")?.Simple ?? e.Type, f.Sex)).ToList();
        if (todayEvents.Count > 0) parts.Add($"Aujourd’hui aussi : {string.Join(", ", todayEvents.Select(Fr.LowerFirst))}.");

        var trend = window.Count > previous ? "en hausse" : window.Count < previous ? "en baisse" : "stable";
        var evidence = $"{Fr.Plural(window.Count, "épisode")} au DITEP {windowLabel}, {previous} {prevLabel} ({trend}). " +
                       "Les épisodes à la maison ne sont pas comptés ici.";
        return new BriefItemDto
        {
            Key = "now",
            Title = _vocab.IsExpert ? "Situation actuelle" : "En ce moment",
            Text = string.Join(" ", parts),
            Evidence = evidence,
            Icon = "calendar-clock",
            Tone = tone,
        };
    }

    private string TodayPhrase(ChildFacts f, Incident e)
    {
        var at = Fr.Time(e.IncidentDate);
        var m = e.DurationMinutes;
        return e.Outcome switch
        {
            ChildFacts.Calmed => $"un moment de tension à {at}, apaisé{Fr.E(f.Sex)}" + (m is int x ? $" en {Fr.Plural(x, "minute")}" : ""),
            ChildFacts.NoHarmCrisis => $"une crise à {at}, sans blessure ni casse",
            ChildFacts.BrokeOut => $"une crise à {at}" + (m is int y ? $" ({Fr.Plural(y, "minute")})" : ""),
            _ => $"un moment difficile à {at}",
        };
    }
}
