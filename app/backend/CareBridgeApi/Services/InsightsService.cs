using System.Globalization;
using CareBridgeApi.Contracts;
using CareBridgeApi.Data;
using CareBridgeApi.Models;
using Microsoft.EntityFrameworkCore;

namespace CareBridgeApi.Services;

/// <summary>
/// Child understanding: summaries, profile (audience-filtered), insights, episodes, calendar (spec §3.4, §4.7).
/// Owner: task B2.
/// </summary>
public interface IInsightsService
{
    /// <summary>Summaries for the child list and the session (in the given order).</summary>
    Task<List<ChildSummaryDto>> GetChildSummariesAsync(IReadOnlyList<string> childIds, CancellationToken ct = default);

    /// <summary>Profile filtered for the current persona's audience; null when the child does not exist.</summary>
    Task<ChildProfileDto?> GetProfileAsync(string childId, CancellationToken ct = default);

    /// <summary><paramref name="source"/>: EXCEL | APP | FAMILLE | null (all).</summary>
    Task<InsightsDto?> GetInsightsAsync(string childId, string? source, CancellationToken ct = default);

    Task<List<EpisodeDto>> GetEpisodesAsync(string childId, EpisodeQuery query, CancellationToken ct = default);

    /// <summary><paramref name="month"/>: "yyyy-MM" (null → the demo clock's month).</summary>
    Task<CalendarDto?> GetCalendarAsync(string childId, string? month, CancellationToken ct = default);
}

public class InsightsService : IInsightsService
{
    private readonly CareBridgeDbContext _db;
    private readonly IClock _clock;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;

    public InsightsService(CareBridgeDbContext db, IClock clock, Vocab vocab, PersonaContext persona)
    {
        _db = db;
        _clock = clock;
        _vocab = vocab;
        _persona = persona;
    }

    private static readonly string[] ToneOrder = { "neutral", "calm", "watch", "tension", "danger" };

    // ------------------------------------------------------------------
    // Child list
    // ------------------------------------------------------------------

    public async Task<List<ChildSummaryDto>> GetChildSummariesAsync(IReadOnlyList<string> childIds, CancellationToken ct = default)
    {
        var result = new List<ChildSummaryDto>();
        var today = _clock.Today;
        var since = _clock.Now.AddDays(-30);
        foreach (var id in childIds)
        {
            var f = (await ChildFacts.LoadAsync(_db, _clock, id, ct))?.For(_persona);
            if (f is null) continue;

            var slots = new DayScorer(f, _vocab, _persona, _clock).Score(today);
            var worst = slots.OrderByDescending(s => s.Score).First();
            var level = DayScorer.LevelFor(worst.Score);
            var past = f.Episodes.Where(e => e.IncidentDate <= _clock.LiveNow).ToList();

            result.Add(new ChildSummaryDto
            {
                Id = f.Id,
                FirstName = f.FirstName,
                Age = f.Age,
                Sex = f.Sex,
                UnitName = f.Unit?.Name,
                AvatarSeed = f.Id,
                TodayLevel = level,
                TodayReason = level switch
                {
                    "tension" => $"{Fr.SlotNoun(worst.Slot)} est souvent un moment sensible.",
                    "watch" => $"{Fr.SlotNoun(worst.Slot)} : à surveiller.",
                    _ => null,
                },
                Episodes30d = past.Count(e => e.IncidentDate >= since),
                LastEpisodeOn = past.Count == 0 ? null : ChildFacts.DateOf(past[^1]),
            });
        }
        return result;
    }

    // ------------------------------------------------------------------
    // Profile (§5.4, audience filter §3.3)
    // ------------------------------------------------------------------

    public async Task<ChildProfileDto?> GetProfileAsync(string childId, CancellationToken ct = default)
    {
        var f = (await ChildFacts.LoadAsync(_db, _clock, childId, ct))?.For(_persona);
        if (f is null) return null;
        var c = f.Child;
        var transport = _persona.IsTransport;

        var selfHarm = f.Episodes.Where(e => e.ViolenceType == ChildFacts.SelfHarmType).ToList();
        var dto = new ChildProfileDto
        {
            Id = c.ChildId,
            FirstName = c.FirstName,
            Age = f.Age,
            Sex = c.Sex,
            BirthYear = c.BirthYear,
            AvatarSeed = c.ChildId,
            UnitId = c.UnitId,
            UnitName = f.Unit?.Name,
            CareMode = c.CareMode is null ? null : new CodeDto { Code = c.CareMode, Label = CareModeLabel(c.CareMode), Icon = "house" },
            PresenceDays = PersonaContext.SplitCodes(c.PresenceDays),
            BoardingNights = PersonaContext.SplitCodes(c.BoardingNights),
            Schooling = c.Schooling is null ? null : new CodeDto { Code = c.Schooling, Label = SchoolingLabel(c.Schooling), Icon = "school" },
            SchoolLevel = c.SchoolLevel is null ? null : SchoolLevelLabel(c.SchoolLevel),
            HomeSector = transport ? null : c.HomeSector,
            TravelMinutes = c.TravelMinutes,
            AdmissionDate = transport ? null : c.AdmissionDate,
            Referent = f.Referent is null ? null : new ReferentDto
            {
                FirstName = f.Referent.FirstName,
                RoleLabel = _vocab.IsExpert ? ReferentExpertRole(f.Referent) : Fr.UpperFirst(f.ReferentRoleLabel()),
            },
            KnownTriggers = f.FileTriggers.Select(x => f.GCode(_vocab, x, "DECLENCHEUR")).ToList(),
            KnownSigns = f.FileSigns.Select(x => f.GCode(_vocab, x, "SIGNE_PRECURSEUR")).ToList(),
            KnownHelps = f.FileHelps.Select(x => f.GCode(_vocab, x, "DESESCALADE")).ToList(),
            KnownAvoid = f.FileAvoid.Select(x => f.GCode(_vocab, x, "DESESCALADE")).ToList(),
            Needs = SplitSentences(c.Needs),
            // fragilities describe the family history: not for the driver
            Fragilities = transport ? new List<string>() : SplitSentences(c.Fragilities),
            ProtectiveFactors = SplitSentences(c.ProtectiveFactors),
            InTheirWords = transport ? new List<string>() : InTheirWords(f),
            SelfHarmVigilance = selfHarm.Count == 0 ? null : new SelfHarmVigilanceDto
            {
                Count = selfHarm.Count,
                LastOn = ChildFacts.DateOf(selfHarm[^1]),
                Note = SelfHarmNote(f),
            },
            Documents = transport ? null : new ChildDocumentsDto
            {
                StayContractStart = c.AdmissionDate,
                StayContractEnd = c.StayContractEndOn,
                ImageRights = ImageRightsLabel(c.ImageRightsStatus),
                CrisisPlanUpdatedOn = c.CrisisPlanUpdatedOn,
            },
            FileFreshness = new FileFreshnessDto
            {
                FileUpdatedOn = c.FileUpdatedOn,
                CrisisPlanUpdatedOn = c.CrisisPlanUpdatedOn,
                Stale = IsStale(c.FileUpdatedOn, 6) || IsStale(c.CrisisPlanUpdatedOn, 12),
            },
        };

        if (!transport)
        {
            // [restricted] fields: parent and referent only (§3.3)
            dto.Diagnoses = SplitSentences(c.KnownConditions);
            dto.DiagnosticHypotheses = SplitSentences(c.DiagnosticHypotheses);
            dto.FamilyContext = c.FamilyContext;
            dto.Siblings = c.Siblings;
            dto.AseStatus = c.AseStatus is null ? null : Humanize(c.AseStatus);
            dto.DocumentedHistory = SplitSentences(c.DocumentedHistory);
            dto.Medication = c.Medication;
            dto.ExternalCare = c.ExternalCare is null ? null : Humanize(c.ExternalCare);
            dto.FunctionalNotes = c.DevelopmentalNotes;
        }
        return dto;
    }

    public static string SelfHarmNote(ChildFacts f)
    {
        var p = Pronouns.For(f.Sex);
        var referent = f.Referent is null ? "son référent" : $"{f.ReferentRoleLabel()}, {f.Referent.FirstName}";
        return $"{Fr.UpperFirst(p.Subject)} lui arrive de se faire du mal quand la tension est forte. " +
               $"Restez près {(p == Pronouns.Feminine ? "d'elle" : "de lui")} et prévenez {referent}.";
    }

    public static List<string> InTheirWords(ChildFacts f) =>
        f.Episodes.Where(e => !string.IsNullOrWhiteSpace(e.ChildWords))
            .GroupBy(e => e.ChildWords!.Trim())
            .OrderByDescending(g => g.Count()).ThenByDescending(g => g.Max(e => e.IncidentDate))
            .Select(g => g.Key)
            .ToList();

    /// <summary>
    /// Pro wording of the referent: the persona's own label when the referent is the caller (Valérie reads
    /// « Éducatrice spécialisée, référente »), else the Excel role in the staff member's gender (equipe.genre).
    /// </summary>
    private string ReferentExpertRole(StaffMember referent)
    {
        var me = _persona.Persona;
        if (me is not null && !string.IsNullOrEmpty(me.StaffId) && me.StaffId == referent.StaffId && !string.IsNullOrWhiteSpace(me.RoleLabel))
            return me.RoleLabel;
        return _vocab.Role(referent.Role, referent.Gender);
    }

    private bool IsStale(DateOnly? d, int months) => d is DateOnly v && v.AddMonths(months) < _clock.Today;

    private static List<string> SplitSentences(string? s) =>
        string.IsNullOrWhiteSpace(s)
            ? new List<string>()
            : s.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(Fr.UpperFirst).ToList();

    private static string CareModeLabel(string code) => code switch
    {
        "JOUR_TEMPS_PLEIN" => "Accueil de jour, à temps plein",
        "JOUR_TEMPS_PARTIEL" => "Accueil de jour, à temps partiel",
        "ACCUEIL_NUIT_SEQUENCE" => "Accueil de jour avec des nuits à l’internat",
        "PMO" => "Accompagnement en milieu ordinaire",
        "AMBULATOIRE" => "Suivi ambulatoire",
        _ => Humanize(code),
    };

    private static string SchoolingLabel(string code) => code switch
    {
        "CLASSE_DITEP_SITE" => "Classe du DITEP, sur place",
        "CLASSE_DITEP_EXTERNALISEE" => "Classe du DITEP dans une école",
        "INCLUSION_CLASSE_ORDINAIRE" => "En classe ordinaire, avec soutien",
        "STAGES_ET_FORMATION_PRO" => "Stages et formation professionnelle",
        _ => Humanize(code),
    };

    private static string SchoolLevelLabel(string code) => code switch
    {
        "CYCLE_2" => "Cycle 2 (CP – CE2)",
        "CYCLE_3" => "Cycle 3 (CM1 – 6e)",
        "CYCLE_4" => "Cycle 4 (5e – 3e)",
        "PRE_PRO_16_18" => "Préprofessionnel (16 – 18 ans)",
        _ => Humanize(code),
    };

    private static string? ImageRightsLabel(string? status)
    {
        if (string.IsNullOrWhiteSpace(status)) return null;
        var s = status.ToLowerInvariant();
        if (s.Contains("refus")) return "Refusé";
        if (s.Contains("accord") || s.Contains("sign")) return "Accordé";
        if (s.Contains("attente")) return "En attente";
        return Fr.UpperFirst(status);
    }

    private static string Humanize(string code) =>
        Fr.UpperFirst(code.Replace('_', ' ').ToLowerInvariant())
            .Replace("ase", "ASE").Replace("mecs", "MECS").Replace("aemo", "AEMO").Replace("cmp", "CMP");

    // ------------------------------------------------------------------
    // Insights (§4.7 Rythme)
    // ------------------------------------------------------------------

    public async Task<InsightsDto?> GetInsightsAsync(string childId, string? source, CancellationToken ct = default)
    {
        var f = (await ChildFacts.LoadAsync(_db, _clock, childId, ct))?.For(_persona);
        if (f is null) return null;
        var eps = f.FilterSource(source).ToList();
        var global = await GlobalStrategyStats.GetAsync(_db, ct);
        var expert = _vocab.IsExpert;

        var calmed = eps.Where(ChildFacts.IsCalmed).ToList();
        var dto = new InsightsDto
        {
            Kpis = new InsightsKpisDto
            {
                Episodes = eps.Count,
                CalmedBefore = calmed.Count,
                CalmedRate = Rate(calmed.Count, eps.Count),
                MedianMinutesCalmed = Median(calmed.Select(e => e.DurationMinutes)),
                MedianMinutesBrokeOut = Median(eps.Where(ChildFacts.IsBrokeOut).Select(e => e.DurationMinutes)),
                FamilyInformedRate = Rate(eps.Count(e => e.FamilyInformed == true), eps.Count),
            },
        };

        // heatmap: weekday 1..5 × slot (non-empty cells only)
        dto.Heatmap = eps
            .Where(e => e.IncidentDate.DayOfWeek is >= DayOfWeek.Monday and <= DayOfWeek.Friday)
            .GroupBy(e => (Fr.IsoWeekday(e.IncidentDate.DayOfWeek), ChildFacts.SlotOf(e)))
            .OrderBy(g => g.Key.Item1).ThenBy(g => g.Key.Item2)
            .Select(g => new HeatmapCellDto { Weekday = g.Key.Item1, Slot = g.Key.Item2, Count = g.Count(), BrokeOut = g.Count(ChildFacts.IsBrokeOut) })
            .ToList();

        dto.ByPlace = eps
            .GroupBy(e => ChildFacts.AtDitep(e) ? e.PlaceId! : EpisodeMapper.OffSiteCode)
            .Select(g =>
            {
                var code = g.Key == EpisodeMapper.OffSiteCode
                    ? new CodeDto { Code = g.Key, Label = expert ? "Hors du DITEP" : "À la maison ou dehors", Icon = "house" }
                    : _vocab.Place(g.Key);
                return Count(code, g.Count(), null);
            })
            .OrderByDescending(x => x.Count).ThenBy(x => x.Code)
            .ToList();

        dto.ByTrigger = eps
            .Where(e => !string.IsNullOrEmpty(e.TriggerCode) && e.TriggerCode != ChildFacts.Unidentified)
            .GroupBy(e => e.TriggerCode!)
            .Select(g => Count(f.GCode(_vocab, g.Key, "DECLENCHEUR"), g.Count(), f.FileTriggers.Contains(g.Key)))
            .OrderByDescending(x => x.Count).ThenBy(x => x.InFile == true ? 1 : 0).ThenBy(x => x.Code)
            .ToList();

        dto.BySign = eps
            .SelectMany(e => ChildFacts.Codes(e.SignCodes).Distinct())
            .GroupBy(x => x)
            .Select(g => Count(f.GCode(_vocab, g.Key, "SIGNE_PRECURSEUR"), g.Count(), f.FileSigns.Contains(g.Key)))
            .OrderByDescending(x => x.Count).ThenBy(x => x.Code)
            .ToList();

        dto.ByType = eps
            .Where(e => !string.IsNullOrEmpty(e.ViolenceType))
            .GroupBy(e => e.ViolenceType!)
            .Select(g => Count(f.GCode(_vocab, g.Key, "TYPE_VIOLENCE"), g.Count(), null))
            .OrderByDescending(x => x.Count).ThenBy(x => x.Code)
            .ToList();

        var stats = ChildFacts.StrategyStats(eps);
        dto.Strategies = stats.Values
            .Select(s =>
            {
                var code = f.GCode(_vocab, s.Code, "DESESCALADE");
                global.TryGetValue(s.Code, out var g);
                return new StrategyStatDto
                {
                    Code = s.Code,
                    Label = code.Label,
                    Icon = code.Icon,
                    Tried = s.Tried,
                    Helped = s.Helped,
                    Rate = Math.Round(s.Rate, 3),
                    InFile = f.FileHelps.Contains(s.Code) ? "helps" : f.FileAvoid.Contains(s.Code) ? "avoid" : null,
                    GlobalRate = GlobalStrategyStats.Rate(global, s.Code) is double gr ? Math.Round(gr, 3) : null,
                    GlobalTried = g?.Tried ?? 0,
                };
            })
            .OrderByDescending(s => s.Helped).ThenByDescending(s => s.Rate).ThenBy(s => s.Code)
            .ToList();

        dto.Monthly = Months(f, eps)
            .Select(m => new MonthlyCountDto
            {
                Month = m,
                Count = eps.Count(e => MonthOf(e) == m),
                BrokeOut = eps.Count(e => MonthOf(e) == m && ChildFacts.IsBrokeOut(e)),
            })
            .ToList();

        dto.Discoveries = Discoveries(f, eps, stats);
        dto.Contexts = Contexts(f, eps);
        return dto;
    }

    private static CodeCountDto Count(CodeDto c, int n, bool? inFile) =>
        new() { Code = c.Code, Label = c.Label, Icon = c.Icon, Count = n, InFile = inFile };

    private static double Rate(int n, int of) => of == 0 ? 0 : Math.Round((double)n / of, 3);

    private static double? Median(IEnumerable<int?> values)
    {
        var v = values.Where(x => x is not null).Select(x => (double)x!.Value).OrderBy(x => x).ToList();
        if (v.Count == 0) return null;
        return v.Count % 2 == 1 ? v[v.Count / 2] : (v[v.Count / 2 - 1] + v[v.Count / 2]) / 2.0;
    }

    private static string MonthOf(Incident e) => e.IncidentDate.ToString("yyyy-MM", CultureInfo.InvariantCulture);

    /// <summary>Every month of the school year (calendar range), plus months of episodes outside it.</summary>
    private static List<string> Months(ChildFacts f, List<Incident> eps)
    {
        var set = new SortedSet<string>(StringComparer.Ordinal);
        if (f.CalendarFirst is DateOnly first && f.CalendarLast is DateOnly last)
        {
            for (var d = new DateOnly(first.Year, first.Month, 1); d <= last; d = d.AddMonths(1))
                set.Add(d.ToString("yyyy-MM", CultureInfo.InvariantCulture));
        }
        foreach (var e in eps) set.Add(MonthOf(e));
        return set.ToList();
    }

    /// <summary>"Ce que le dossier ne dit pas encore" (§4.7): observed patterns vs the child's file.</summary>
    private List<string> Discoveries(ChildFacts f, List<Incident> eps, Dictionary<string, ChildFacts.StrategyStat> stats)
    {
        var list = new List<string>();
        var expert = _vocab.IsExpert;

        foreach (var g in eps.Where(e => !string.IsNullOrEmpty(e.TriggerCode) && e.TriggerCode != ChildFacts.Unidentified)
                     .GroupBy(e => e.TriggerCode!).Where(g => g.Count() >= 2 && !f.FileTriggers.Contains(g.Key))
                     .OrderByDescending(g => g.Count()))
            list.Add($"« {f.GLabel(_vocab, g.Key, "DECLENCHEUR")} » revient dans {Fr.Plural(g.Count(), "épisode")}. Ce n’est pas encore noté dans son dossier.");

        foreach (var g in eps.SelectMany(e => ChildFacts.Codes(e.SignCodes).Distinct()).GroupBy(x => x)
                     .Where(g => g.Count() >= 2 && !f.FileSigns.Contains(g.Key)).OrderByDescending(g => g.Count()))
            list.Add($"Signe repéré {Fr.Plural(g.Count(), "fois", "fois")} : « {f.GLabel(_vocab, g.Key, "SIGNE_PRECURSEUR")} ». Pas encore dans son dossier.");

        foreach (var s in stats.Values.Where(s => s.Helped >= 2 && s.Rate >= 0.66 && !f.FileHelps.Contains(s.Code)
                                                 && _vocab.Find(s.Code, "DESESCALADE")?.Polarity != "avoid")
                     .OrderByDescending(s => s.Helped))
            list.Add($"« {f.GLabel(_vocab, s.Code, "DESESCALADE")} » a aidé {Fr.Ratio(s.Helped, s.Tried, expert)}. Ce n’est pas encore dans son plan de crise.");

        foreach (var s in stats.Values.Where(s => f.FileHelps.Contains(s.Code) && s.Tried >= 2 && s.Rate < 0.5))
            list.Add($"« {f.GLabel(_vocab, s.Code, "DESESCALADE")} » est dans son dossier mais n’a aidé que {Fr.Ratio(s.Helped, s.Tried, expert)}.");

        foreach (var code in f.FileTriggers.Where(t => !eps.Any(e => e.TriggerCode == t)))
            list.Add($"Son dossier note « {f.GLabel(_vocab, code, "DECLENCHEUR")} », mais ce n’est apparu dans aucun épisode cette année.");

        return list;
    }

    private List<ContextCountDto> Contexts(ChildFacts f, List<Incident> eps)
    {
        var p = Pronouns.For(f.Sex);
        var list = new List<ContextCountDto>();
        var known = eps.Where(e => e.ResponderKnowsChild is not null).ToList();
        if (known.Count > 0)
            list.Add(new ContextCountDto { Label = $"Le premier adulte ne {p.Object} connaissait pas", Count = known.Count(e => e.ResponderKnowsChild == false), Of = known.Count });
        list.Add(new ContextCountDto { Label = "Des signes repérés avant", Count = eps.Count(e => ChildFacts.Codes(e.SignCodes).Count > 0), Of = eps.Count });

        var withCalendar = eps.Where(e => f.CalendarOn(ChildFacts.DateOf(e)) is not null).ToList();
        if (withCalendar.Count > 0)
            list.Add(new ContextCountDto { Label = "Dans la semaine qui suit des vacances", Count = withCalendar.Count(e => f.CalendarOn(ChildFacts.DateOf(e))!.PostHoliday), Of = withCalendar.Count });

        var visible = f.VisibleEvents(_persona).Where(e => ChildFacts.EventTone(e, _vocab) == "tension").ToList();
        list.Add(new ContextCountDto
        {
            Label = "Après un événement difficile (dans les 2 jours)",
            Count = eps.Count(e =>
            {
                var d = ChildFacts.DateOf(e);
                return visible.Any(ev => ev.Date <= d && ev.Date >= d.AddDays(-2));
            }),
            Of = eps.Count,
        });
        list.Add(new ContextCountDto { Label = "La famille a été prévenue", Count = eps.Count(e => e.FamilyInformed == true), Of = eps.Count });

        if (_persona.IsReferent)
        {
            var staffed = eps.Where(e => e.StaffPlanned is not null && e.StaffPresent is not null).ToList();
            if (staffed.Count > 0)
                list.Add(new ContextCountDto { Label = "Équipe en effectif réduit", Count = staffed.Count(e => e.StaffPresent < e.StaffPlanned), Of = staffed.Count });
        }
        return list;
    }

    // ------------------------------------------------------------------
    // Episodes (§4.7 Histoire)
    // ------------------------------------------------------------------

    public async Task<List<EpisodeDto>> GetEpisodesAsync(string childId, EpisodeQuery query, CancellationToken ct = default)
    {
        var f = (await ChildFacts.LoadAsync(_db, _clock, childId, ct))?.For(_persona);
        if (f is null) return new List<EpisodeDto>();
        IEnumerable<Incident> eps = f.FilterSource(query.Source);
        if (query.From is DateOnly from) eps = eps.Where(e => ChildFacts.DateOf(e) >= from);
        if (query.To is DateOnly to) eps = eps.Where(e => ChildFacts.DateOf(e) <= to);
        if (!string.IsNullOrWhiteSpace(query.PlaceId))
        {
            var place = query.PlaceId.Trim();
            eps = place.Equals(EpisodeMapper.OffSiteCode, StringComparison.OrdinalIgnoreCase)
                ? eps.Where(e => !ChildFacts.AtDitep(e))
                : eps.Where(e => string.Equals(e.PlaceId, place, StringComparison.OrdinalIgnoreCase));
        }
        if (!string.IsNullOrWhiteSpace(query.Slot))
            eps = eps.Where(e => string.Equals(ChildFacts.SlotOf(e), query.Slot.Trim(), StringComparison.OrdinalIgnoreCase));

        eps = eps.OrderByDescending(e => e.IncidentDate).ThenByDescending(e => e.IncidentId);
        if (query.Take is int take and > 0) eps = eps.Take(take);

        var mapper = new EpisodeMapper(f, _vocab, _persona, _clock);
        return eps.Select(mapper.Map).ToList();
    }

    // ------------------------------------------------------------------
    // Calendar (§4.7 Rythme, P1)
    // ------------------------------------------------------------------

    public async Task<CalendarDto?> GetCalendarAsync(string childId, string? month, CancellationToken ct = default)
    {
        var f = (await ChildFacts.LoadAsync(_db, _clock, childId, ct))?.For(_persona);
        if (f is null) return null;

        var first = DateTime.TryParseExact(month?.Trim(), "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out var m)
            ? new DateOnly(m.Year, m.Month, 1)
            : new DateOnly(_clock.Today.Year, _clock.Today.Month, 1);

        var events = f.VisibleEvents(_persona).ToList();
        var dto = new CalendarDto { Month = first.ToString("yyyy-MM", CultureInfo.InvariantCulture) };
        for (var d = first; d.Month == first.Month; d = d.AddDays(1))
        {
            var (status, reason, post) = f.DayStatus(d);
            var dayEps = f.Episodes.Where(e => ChildFacts.DateOf(e) == d).ToList();
            var tones = dayEps.Select(e => _vocab.Find(e.Outcome, "EVOLUTION")?.Tone ?? "neutral").ToList();
            var fb = _persona.IsTransport ? null : f.Feedbacks.Where(x => x.Date == d).OrderBy(x => x.CreatedAt).LastOrDefault();

            dto.Days.Add(new CalendarDayDto
            {
                Date = d,
                Status = status,
                Reason = reason,
                PostHoliday = post,
                Episodes = dayEps.Count,
                WorstTone = tones.Count == 0 ? null : tones.OrderByDescending(t => Array.IndexOf(ToneOrder, t)).First(),
                Events = events.Where(e => e.Date == d)
                    .Select(e => new CalendarEventDto { Type = f.GCode(_vocab, e.Type, "TYPE_EVENEMENT") })
                    .ToList(),
                FeedbackMood = fb?.Mood,
            });
        }
        return dto;
    }
}
