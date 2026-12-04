using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;

namespace CareBridgeApi.Services;

/// <summary>"Sa journée" scoring (spec §4.2) and tips (§4.6). Owner: task B2.</summary>
public interface IDayService
{
    /// <summary>Day ribbon for the child; null when the child does not exist.</summary>
    Task<DayDto?> GetDayAsync(string childId, DateOnly date, CancellationToken ct = default);

    /// <summary>
    /// Tip for the given day (first applicable rule of §4.6). Used by Aujourd'hui and the evening feedback:
    /// for the feedback's "tomorrowTip", call it with the demo clock's today (rule 3 looks at the next day).
    /// </summary>
    Task<TipDto?> GetTipAsync(string childId, DateOnly date, CancellationToken ct = default);
}

public class DayService : IDayService
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;
    private readonly TipService _tips;

    public DayService(CareBridgeDbContext db, IClock clock, Vocab vocab, PersonaContext persona)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _persona = persona;
        _tips = new TipService(db, clock, vocab, persona);
    }

    public async Task<DayDto?> GetDayAsync(string childId, DateOnly date, CancellationToken ct = default)
    {
        var facts = (await ChildFacts.LoadAsync(_db, _clock, childId, ct))?.For(_persona);
        if (facts is null) return null;
        return await BuildDayAsync(facts, date, ct);
    }

    /// <summary>Builds the day from already loaded facts (also used for the child list's "today" level).</summary>
    public async Task<DayDto> BuildDayAsync(ChildFacts facts, DateOnly date, CancellationToken ct = default)
    {
        var scorer = new DayScorer(facts, _vocab, _persona, _clock);
        var slots = scorer.Score(date);
        var (status, reason, post) = facts.DayStatus(date);
        var tip = await _tips.BuildAsync(facts, date, slots, ct);
        return new DayDto
        {
            Date = date,
            WeekdayLabel = Fr.Weekday(date),
            Calendar = new DayCalendarDto { Status = status, Reason = reason, PostHoliday = post },
            Slots = slots,
            Events = facts.VisibleEvents(_persona).Where(e => e.Date == date).Select(e => facts.EventDto(e, _vocab, _persona)).ToList(),
            Tip = tip,
        };
    }

    public async Task<TipDto?> GetTipAsync(string childId, DateOnly date, CancellationToken ct = default)
    {
        var facts = (await ChildFacts.LoadAsync(_db, _clock, childId, ct))?.For(_persona);
        if (facts is null) return null;
        var slots = new DayScorer(facts, _vocab, _persona, _clock).Score(date);
        return await _tips.BuildAsync(facts, date, slots, ct);
    }
}

/// <summary>
/// Deterministic score per slot (spec §4.2):
/// 2.0 × episodes same weekday and slot + 0.5 × episodes other weekdays same slot
/// + 1.0 × evening feedbacks of the last 14 days marking the slot as tired
/// + 1.0 if a "tension" life event (child, unit, establishment) happened in the 2 previous days (or today)
/// + 1.0 on a post-holiday day. tension ≥ 5, watch ≥ 2.5.
/// A tired slot on a day that already has an episode in that slot is not counted twice (the episode term covers it).
/// </summary>
public sealed class DayScorer
{
    public const double TensionAt = 5.0;
    public const double WatchAt = 2.5;

    private readonly ChildFacts _f;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;
    private readonly EpisodeMapper _mapper;

    public DayScorer(ChildFacts facts, Vocab vocab, PersonaContext persona, IClock clock)
    {
        _f = facts;
        _vocab = vocab;
        _persona = persona;
        _mapper = new EpisodeMapper(facts, vocab, persona, clock);
    }

    public static string LevelFor(double score) => score >= TensionAt ? "tension" : score >= WatchAt ? "watch" : "calm";

    public List<DaySlotDto> Score(DateOnly date)
    {
        var (status, _, postHoliday) = _f.DayStatus(date);
        var ditepDay = _f.IsDitepDay(date);
        var weekday = date.DayOfWeek;
        var dayCode = Fr.DayCode(weekday);
        var rhythm = ditepDay && _f.Rhythm.TryGetValue(dayCode, out var r) ? r : new Dictionary<string, WeeklyRhythm>();
        var boardTonight = _f.BoardingNights.Contains(dayCode);
        var boardedLastNight = _f.BoardingNights.Contains(Fr.DayCode(date.AddDays(-1).DayOfWeek));

        // On closed days the child is at home: DITEP history does not describe those moments.
        var history = status == "OUVERT" ? _f.Episodes : _f.Episodes.Where(e => !ChildFacts.AtDitep(e)).ToList();

        var fbFrom = date.AddDays(-13);
        var recentFeedbacks = _f.Feedbacks.Where(fb => fb.Date >= fbFrom && fb.Date <= date).ToList();
        var episodeSlotsByDate = _f.Episodes
            .GroupBy(ChildFacts.DateOf)
            .ToDictionary(g => g.Key, g => g.Select(ChildFacts.SlotOf).ToHashSet());
        var todayFeedback = _f.Feedbacks.Where(fb => fb.Date == date).OrderBy(fb => fb.CreatedAt).LastOrDefault();

        var tensionEvent = _f.VisibleEvents(_persona)
            .Where(e => e.Date >= date.AddDays(-2) && e.Date <= date && ChildFacts.EventTone(e, _vocab) == "tension")
            .OrderByDescending(e => e.Date)
            .FirstOrDefault();

        var dayEpisodes = _f.Episodes.Where(e => ChildFacts.DateOf(e) == date).ToList();
        var slots = new List<DaySlotDto>();

        foreach (var s in ChildFacts.SlotIds)
        {
            rhythm.TryGetValue(s, out var row);
            var where = WhereFor(s, row, ditepDay, boardTonight, boardedLastNight);
            var hours = row?.Start is not null && row.End is not null ? (row.Start.Value, row.End.Value) : _f.DefaultHours[s];

            var same = history.Count(e => ChildFacts.SlotOf(e) == s && e.IncidentDate.DayOfWeek == weekday);
            var other = history.Count(e => ChildFacts.SlotOf(e) == s && e.IncidentDate.DayOfWeek != weekday);
            var tired = recentFeedbacks.Count(fb =>
                ChildFacts.Codes(fb.TiredSlots).Contains(s)
                && !(episodeSlotsByDate.TryGetValue(fb.Date, out var es) && es.Contains(s)));

            var terms = new List<(double Weight, string Reason)>();
            if (same > 0) terms.Add((2.0 * same, $"{Fr.Plural(same, "épisode")} les {Fr.Weekday(date)}s {Fr.SlotWhen(s)}"));
            if (other > 0) terms.Add((0.5 * other, $"{Fr.Plural(other, "épisode")} {Fr.SlotWhen(s)} les autres jours"));
            if (tired > 0) terms.Add((1.0 * tired, $"Fatigue notée {Fr.Plural(tired, "soir")} à ce moment"));
            if (tensionEvent is not null)
            {
                var label = Fr.Gender(_vocab.Find(tensionEvent.Type, "TYPE_EVENEMENT")?.Simple ?? tensionEvent.Type, _f.Sex);
                var when = tensionEvent.Date == date ? "aujourd’hui" : Fr.Date(tensionEvent.Date);
                terms.Add((1.0, $"{label} ({when})"));
            }
            if (postHoliday && status == "OUVERT") terms.Add((1.0, "Retour de vacances"));

            var score = Math.Round(terms.Sum(t => t.Weight), 1);
            var slotEpisodes = dayEpisodes.Where(e => ChildFacts.SlotOf(e) == s).Select(_mapper.Map).ToList();

            slots.Add(new DaySlotDto
            {
                Slot = s,
                Label = FrenchText.Apostrophes(SlotLabel(s, row)),
                Start = hours.Item1.ToString("HH:mm"),
                End = hours.Item2.ToString("HH:mm"),
                Where = where,
                Activity = where == "home" ? null : FrenchText.ApostrophesOrNull(row?.Label),
                Level = LevelFor(score),
                Score = score,
                Reasons = terms.OrderByDescending(t => t.Weight).Select(t => t.Reason).ToList(),
                Episodes = slotEpisodes,
                Feedback = todayFeedback is null || _persona.IsTransport ? null : new DaySlotFeedbackDto
                {
                    Tired = ChildFacts.Codes(todayFeedback.TiredSlots).Contains(s),
                    LowMoment = todayFeedback.LowMoment != "none" && todayFeedback.LowSlot == s,
                },
            });
        }
        return slots;
    }

    private string SlotLabel(string slot, WeeklyRhythm? row)
    {
        if (_vocab.IsExpert && !string.IsNullOrEmpty(row?.Label)) return row.Label!;
        return _vocab.Slot(slot).Label;
    }

    /// <summary>ditep | home | transport, from the unit rhythm, presence days and boarding nights.</summary>
    private static string WhereFor(string slot, WeeklyRhythm? row, bool ditepDay, bool boardTonight, bool boardedLastNight)
    {
        if (!ditepDay || row is null) return "home";
        switch (slot)
        {
            case "S7" or "S8" or "S9":
                return boardTonight ? "ditep" : "home";
            case "S1":
                return boardedLastNight ? "ditep" : "home";
        }
        var isTransport = row.ActivityType?.Contains("transport", StringComparison.OrdinalIgnoreCase) == true
                          || row.Label?.Contains("transport", StringComparison.OrdinalIgnoreCase) == true;
        if (isTransport && ((slot == "S2" && !boardedLastNight) || (slot == "S6" && !boardTonight))) return "transport";
        return "ditep";
    }
}
