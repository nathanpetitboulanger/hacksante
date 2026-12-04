using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using CareBridgeApi.Models;
using CareBridgeApi.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using static CareBridgeApi.Services.RelaisPhrases;

namespace CareBridgeApi.Data;

/// <summary>
/// Builds the forum from the Excel incidents and staff plus <c>Seed/generated/forum-extra.json</c>
/// (spec §5.7). Runs after the Excel and generated seeders and reads what they stored.
/// <list type="number">
/// <item>Situation threads: one per trigger with ≥ 3 Excel incidents that used a technique; replies = the
/// strategies that calmed it (counts from the Excel), authored by the staff member who succeeded most often.</item>
/// <item>8 "retours d'expérience": anonymised Excel narratives (hand-polished overrides from forum-extra.json).</item>
/// <item>Extras: hand-written posts from forum-extra.json (parents, former young people, self-care).</item>
/// </list>
/// Fully deterministic: no randomness, likes from Excel success counts plus a stable hash.
/// </summary>
public static class ForumSeeder
{
    private const string Success = "DESESCALADE_REUSSIE";
    private const string Unidentified = "NON_IDENTIFIE";

    /// <summary>Generated question voices for situation threads (§5.7.1). None is an Excel young person or staff name.</summary>
    private static readonly (string Name, string Role)[] Voices =
    {
        ("Sabrina", "Maman"),
        ("Laurent", "Papa"),
        ("Nadège", "Assistante familiale"),
        ("Grégory", "Papa, nouveau sur Relais"),
        ("Patricia", "Grand-mère"),
        ("Karine", "Maman, nouvelle sur Relais"),
    };

    /// <summary>Places whose plain label has no preposition, phrased for "souvent {place}".</summary>
    private static readonly Dictionary<string, string> PlacePhrases = new()
    {
        ["L07"] = "dans la salle de vie de l'internat",
        ["L09"] = "dans le couloir de l'internat",
        ["L11"] = "en salle d'apaisement",
        ["L12"] = "au bureau ou à l'infirmerie",
    };

    private static readonly Regex AdminSentence = new(
        @"^(Repris en |Fiche d'événement|Durée totale|Débriefing|Famille informée|ASE informée|Information)",
        RegexOptions.CultureInvariant);

    public static void Seed(CareBridgeDbContext db, string seedRoot, ILogger logger)
    {
        if (db.ForumPosts.Any())
        {
            logger.LogInformation("ForumSeeder: forum already seeded, skipping");
            return;
        }

        // Demo clock (spec G12). The seeder has no DI: same default as DemoClock / appsettings.
        var demoNow = DateTime.Parse(DemoClock.DefaultNow, CultureInfo.InvariantCulture);
        var vocab = VocabFile.Load(Path.Combine(seedRoot, "generated", "vocab-fr.json"));
        var extra = LoadExtra(Path.Combine(seedRoot, "generated", "forum-extra.json"));

        var incidents = db.Incidents.AsNoTracking().Where(i => i.Source == "EXCEL").OrderBy(i => i.IncidentCode).ToList();
        var children = db.ChildProfiles.AsNoTracking().ToDictionary(c => c.ChildId);
        var staff = db.StaffMembers.AsNoTracking().ToDictionary(s => s.StaffId);
        if (incidents.Count == 0)
            logger.LogWarning("ForumSeeder: no Excel incident in the database, only the hand-written posts are seeded");

        var ctx = new Ctx(vocab, incidents, children, staff, demoNow);
        var posts = new List<ForumPost>();
        posts.AddRange(SituationThreads(ctx));
        posts.AddRange(ExperiencePosts(ctx, extra.Overrides));
        posts.AddRange(ExtraPosts(extra.Posts, demoNow));

        db.ForumPosts.AddRange(posts);
        db.SaveChanges();

        // Safety net for the "no child first name in the forum" rule (spec §8.2 B4).
        var names = FirstNamesRegex(children.Values.Select(c => c.FirstName));
        foreach (var p in posts)
        {
            foreach (var text in new[] { p.Title, p.Body }.Concat(p.Replies.Select(r => r.Text)))
            {
                var m = names.Match(text);
                if (m.Success) logger.LogWarning("ForumSeeder: post {Title} contains the first name {Name}", p.Title, m.Value);
            }
        }

        logger.LogInformation("ForumSeeder: {Posts} posts ({Situations} situation threads, {Retours} retours d'expérience, {Extras} extras), {Replies} replies",
            posts.Count, posts.Count(p => p.FromDataset && p.SourceIncidentCode is null),
            posts.Count(p => p.SourceIncidentCode is not null), posts.Count(p => !p.FromDataset), posts.Sum(p => p.Replies.Count));
    }

    // ------------------------------------------------------------------
    // 1. Situation threads (§5.7.1)
    // ------------------------------------------------------------------

    private static IEnumerable<ForumPost> SituationThreads(Ctx ctx)
    {
        var withTechnique = ctx.Incidents.Where(i => Split(i.StrategyCodes).Count > 0).ToList();
        var triggers = withTechnique
            .Where(i => !string.IsNullOrEmpty(i.TriggerCode) && i.TriggerCode != Unidentified)
            .GroupBy(i => i.TriggerCode!)
            .Where(g => g.Count() >= 3)
            .OrderBy(g => g.Key, StringComparer.Ordinal)
            .ToList();

        for (var k = 0; k < triggers.Count; k++)
        {
            var trigger = triggers[k].Key;
            var rows = triggers[k].ToList();
            var stats = StrategyStats(rows);

            // Most frequent age band and place among this trigger's incidents.
            var ageBand = rows.Select(i => ctx.AgeOf(i.ChildId)).Where(a => a is not null)
                .GroupBy(a => AgeBand(a!.Value)).OrderByDescending(g => g.Count()).ThenBy(g => g.Key).Select(g => g.Key)
                .FirstOrDefault() ?? "6-10";
            var placeId = rows.Where(i => i.PlaceId is not null).GroupBy(i => i.PlaceId!)
                .OrderByDescending(g => g.Count()).ThenBy(g => g.Key).Select(g => g.Key).FirstOrDefault();

            var voice = Voices[k % Voices.Length];
            var triggerSimple = ctx.Vocab.Simple("DECLENCHEUR", trigger);
            var kids = ageBand == "15-18" ? "les jeunes" : "les enfants";
            var placeText = placeId is null ? string.Empty : $", souvent {ctx.PlacePhrase(placeId)}";
            var created = ctx.DemoNow.Date
                .AddDays(-(4 + (int)Math.Round(k * 55.0 / Math.Max(1, triggers.Count - 1))))
                .AddHours(8 + StableHash(trigger) % 13).AddMinutes(StableHash(trigger + "m") % 60);

            var post = new ForumPost
            {
                Topic = ctx.Vocab.Topic(trigger) ?? "changements",
                Title = $"{Quote(triggerSimple)}{Thin}: comment vous faites{Thin}?",
                Body = $"Mon enfant réagit fort {ReactsTo(trigger, triggerSimple)}. Au DITEP, cela concerne surtout {kids} {AgeBandWords(ageBand)}{placeText}. "
                     + $"Qu'est-ce qui l'apaise chez vous{Thin}?",
                AuthorName = voice.Name,
                AuthorBadge = "parent",
                AuthorRoleLabel = voice.Role,
                AuthorAvatarSeed = Fold(voice.Name),
                TriggerCode = trigger,
                AgeBand = ageBand,
                PlaceId = placeId,
                FromDataset = true,
                CreatedAt = created,
                Source = "EXCEL",
            };

            // Up to 3 "do" strategies tried ≥ 2 times, by successes then rate.
            // Decision (B4): when no "do" strategy reaches 2 tries, keep the best single try so no thread is empty.
            var best = BestDo(stats, ctx, minTried: 2);
            if (best.Count == 0) best = BestDo(stats, ctx, minTried: 1).Take(1).ToList();
            var replyAt = created;
            var usedExamples = new HashSet<string>();
            foreach (var s in best)
            {
                replyAt = NextReplyTime(replyAt, trigger + s.Code);
                var author = ctx.BestStaff(rows, s.Code);
                var example = ctx.Example(rows, s.Code, usedExamples);
                post.Replies.Add(new ForumReply
                {
                    Text = $"{ctx.Vocab.Simple("DESESCALADE", s.Code)}. Chez nous, ça a apaisé la situation {s.Helped} fois sur {s.Tried}."
                         + (example is null ? string.Empty : " " + example),
                    StrategyCode = s.Code,
                    EvidenceHelped = s.Helped,
                    EvidenceTried = s.Tried,
                    BaseLikes = s.Helped * 3 + StableHash($"{trigger}:{s.Code}") % 5,
                    CreatedAt = Min(replyAt, ctx.DemoNow.AddHours(-1)),
                    Source = "EXCEL",
                }.WithStaffAuthor(author, ctx));
            }

            // One "what did not work" reply: least successful strategy (n ≥ 3), preferring an "avoid" code.
            // Decision (B4): only strategies that calmed less than half the time, so the sentence is never
            // contradicted by its own numbers (e.g. a firm reminder of the rule worked 3 times out of 4 here).
            var chosen = best.Select(b => b.Code).ToHashSet();
            var candidates = stats.Values.Where(s => s.Tried >= 3 && s.Rate < 0.5 && !chosen.Contains(s.Code)).ToList();
            var worst = candidates.Where(s => ctx.Vocab.Polarity(s.Code) == "avoid")
                            .OrderBy(s => s.Rate).ThenByDescending(s => s.Tried).ThenBy(s => s.Code, StringComparer.Ordinal).FirstOrDefault()
                        ?? candidates
                            .OrderBy(s => s.Rate).ThenByDescending(s => s.Tried).ThenBy(s => s.Code, StringComparer.Ordinal).FirstOrDefault();
            if (worst is not null)
            {
                var avoid = ctx.Vocab.Polarity(worst.Code) == "avoid";
                var lead = avoid ? "Ce qui n'a pas marché chez nous" : "Ce qui a moins bien marché chez nous";
                replyAt = NextReplyTime(replyAt, trigger + worst.Code);
                post.Replies.Add(new ForumReply
                {
                    Text = $"{lead}{Thin}: {LowerFirst(ctx.Vocab.Simple("DESESCALADE", worst.Code))} ({worst.Helped} sur {worst.Tried}).",
                    StrategyCode = worst.Code,
                    EvidenceHelped = worst.Helped,
                    EvidenceTried = worst.Tried,
                    BaseLikes = worst.Helped * 3 + StableHash($"{trigger}:{worst.Code}") % 5,
                    CreatedAt = Min(replyAt, ctx.DemoNow.AddHours(-1)),
                    Source = "EXCEL",
                }.WithStaffAuthor(ctx.MostTriedStaff(rows, worst.Code), ctx));
            }

            post.BaseLikes = post.Replies.Sum(r => r.BaseLikes) / 2;
            post.ValidatedByPro = post.Replies.Any(r => r.ValidatedByPro);
            yield return post;
        }
    }

    // ------------------------------------------------------------------
    // 2. Retours d'expérience (§5.7.2)
    // ------------------------------------------------------------------

    private static IEnumerable<ForumPost> ExperiencePosts(Ctx ctx, Dictionary<string, OverrideJson> overrides)
    {
        var picked = new List<Incident>();
        var seenTriggers = new HashSet<string>();
        foreach (var i in ctx.Incidents.Where(i => i.Outcome == Success && (i.Description?.Length ?? 0) >= 250))
        {
            var key = i.TriggerCode ?? Unidentified;
            if (!seenTriggers.Add(key)) continue;
            picked.Add(i);
            if (picked.Count == 8) break;
        }

        var globalStats = StrategyStats(ctx.Incidents);
        for (var k = 0; k < picked.Count; k++)
        {
            var i = picked[k];
            var strategies = Split(i.StrategyCodes);
            var top = strategies.FirstOrDefault();
            overrides.TryGetValue(i.IncidentCode, out var ov);
            var title = ov?.Title ?? (top is null
                ? $"Retour d'expérience{Thin}: {LowerFirst(ctx.Vocab.Simple("DECLENCHEUR", i.TriggerCode ?? Unidentified))}"
                : $"Ce qui a marché{Thin}: {LowerFirst(ctx.Vocab.Simple("DESESCALADE", top))}");
            var body = ov?.Body ?? Anonymise(i, ctx);

            var created = ctx.DemoNow.Date.AddDays(-(10 + k * 6))
                .AddHours(17 + StableHash(i.IncidentCode) % 4).AddMinutes(StableHash(i.IncidentCode + "m") % 60);
            var age = ctx.AgeOf(i.ChildId);
            var post = new ForumPost
            {
                Topic = ctx.Vocab.Topic(i.TriggerCode) ?? "changements",
                Title = title,
                Body = body,
                TriggerCode = i.TriggerCode ?? Unidentified,
                AgeBand = age is null ? null : AgeBand(age.Value),
                PlaceId = i.PlaceId,
                FromDataset = true,
                SourceIncidentCode = i.IncidentCode,
                CreatedAt = created,
                Source = "EXCEL",
            }.WithStaffAuthor(i.ResponderId is not null && ctx.Staff.TryGetValue(i.ResponderId, out var st) ? st : null, ctx);

            // One evidence reply: how often the technique used here calmed things at the DITEP overall.
            // Without a technique in the Excel row, the strategy that calmed this trigger most often instead.
            var replyCode = top;
            Stat? g = null;
            string scope = "toutes situations confondues";
            if (top is not null) globalStats.TryGetValue(top, out g);
            else if (i.TriggerCode is { } t && t != Unidentified)
            {
                g = BestDo(StrategyStats(ctx.Incidents.Where(x => x.TriggerCode == t)), ctx, minTried: 2).FirstOrDefault();
                replyCode = g?.Code;
                scope = "dans ce genre de situation";
            }
            if (replyCode is not null && g is not null)
            {
                var by = ctx.BestStaff(ctx.Incidents, replyCode, exceptStaffId: post.AuthorStaffId);
                post.Replies.Add(new ForumReply
                {
                    Text = $"{ctx.Vocab.Simple("DESESCALADE", replyCode)}. Au DITEP, {scope}, ça a apaisé {g.Helped} fois sur {g.Tried}.",
                    StrategyCode = replyCode,
                    EvidenceHelped = g.Helped,
                    EvidenceTried = g.Tried,
                    BaseLikes = Math.Min(g.Helped, 10) * 2 + StableHash(i.IncidentCode) % 5,
                    CreatedAt = Min(NextReplyTime(created, i.IncidentCode + replyCode), ctx.DemoNow.AddHours(-1)),
                    Source = "EXCEL",
                }.WithStaffAuthor(by, ctx));
            }

            post.BaseLikes = post.Replies.Sum(r => r.BaseLikes) / 2 + 6 + StableHash(i.IncidentCode + "p") % 6;
            yield return post;
        }
    }

    /// <summary>"do" strategies tried at least <paramref name="minTried"/> times, by successes then rate (top 3).</summary>
    private static List<Stat> BestDo(Dictionary<string, Stat> stats, Ctx ctx, int minTried) =>
        stats.Values
            .Where(s => s.Tried >= minTried && ctx.Vocab.Polarity(s.Code) == "do")
            .OrderByDescending(s => s.Helped).ThenByDescending(s => s.Rate).ThenBy(s => s.Code, StringComparer.Ordinal)
            .Take(3)
            .ToList();

    /// <summary>§5.7.2 anonymisation, used only when forum-extra.json has no hand-polished override.</summary>
    private static string Anonymise(Incident i, Ctx ctx)
    {
        var text = i.Description ?? string.Empty;
        if (ctx.Children.TryGetValue(i.ChildId, out var child) && !string.IsNullOrWhiteSpace(child.FirstName))
        {
            var noun = ChildNoun(ctx.AgeOf(i.ChildId)) == "jeune" ? "le jeune" : "l'enfant";
            var name = Regex.Escape(child.FirstName);
            var of = noun == "le jeune" ? "du jeune" : "de l'enfant";
            text = Regex.Replace(text, $@"\b[dD]['’]{name}\b", m => m.Value[0] == 'D' ? UpperFirst(of) : of);
            text = Regex.Replace(text, $@"\b[qQ]u['’]{name}\b", m => (m.Value[0] == 'Q' ? "Que " : "que ") + noun);
            text = Regex.Replace(text, $@"(?<![\p{{L}}]){name}(?![\p{{L}}])", noun);
        }
        var sentences = Regex.Split(text, @"(?<=[.!?])\s+")
            .Select(s => s.Trim())
            .Where(s => s.Length > 0 && !AdminSentence.IsMatch(s))
            .Select(UpperFirst);
        return string.Join(" ", sentences);
    }

    private static string ChildNoun(int? age) => age is >= 12 ? "jeune" : "enfant";

    // ------------------------------------------------------------------
    // 3. Extras (§5.7.3)
    // ------------------------------------------------------------------

    private static IEnumerable<ForumPost> ExtraPosts(List<ExtraPostJson> extras, DateTime demoNow)
    {
        foreach (var x in extras)
        {
            var post = new ForumPost
            {
                Topic = x.Topic,
                Title = x.Title,
                Body = x.Body,
                AuthorName = x.Author.Name,
                AuthorBadge = x.Author.Badge,
                AuthorRoleLabel = x.Author.RoleLabel,
                AuthorAvatarSeed = x.Author.AvatarSeed ?? Fold(x.Author.Name),
                AuthorStaffId = x.Author.StaffId,
                TriggerCode = x.TriggerCode,
                BaseLikes = x.Likes,
                ValidatedByPro = x.ValidatedByPro,
                FromDataset = false,
                CreatedAt = At(demoNow, x.DaysBeforeDemoNow, x.Time),
                Source = "seed",
            };
            foreach (var r in x.Replies)
            {
                post.Replies.Add(new ForumReply
                {
                    Text = r.Text,
                    AuthorName = r.Author.Name,
                    AuthorBadge = r.Author.Badge,
                    AuthorRoleLabel = r.Author.RoleLabel,
                    AuthorAvatarSeed = r.Author.AvatarSeed ?? Fold(r.Author.Name),
                    AuthorStaffId = r.Author.StaffId,
                    StrategyCode = r.StrategyCode,
                    BaseLikes = r.Likes,
                    ValidatedByPro = r.ValidatedByPro,
                    CreatedAt = At(demoNow, r.DaysBeforeDemoNow, r.Time),
                    Source = "seed",
                });
            }
            yield return post;
        }

        static DateTime At(DateTime now, int days, string? time) =>
            now.Date.AddDays(-days).Add(TimeOnly.TryParse(time, CultureInfo.InvariantCulture, out var t) ? t.ToTimeSpan() : TimeSpan.FromHours(12));
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    private sealed record Stat(string Code)
    {
        public int Tried { get; set; }
        public int Helped { get; set; }
        public double Rate => Tried == 0 ? 0 : (double)Helped / Tried;
    }

    private static Dictionary<string, Stat> StrategyStats(IEnumerable<Incident> rows)
    {
        var stats = new Dictionary<string, Stat>();
        foreach (var i in rows)
        {
            foreach (var code in Split(i.StrategyCodes).Distinct())
            {
                if (!stats.TryGetValue(code, out var s)) stats[code] = s = new Stat(code);
                s.Tried++;
                if (i.Outcome == Success) s.Helped++;
            }
        }
        return stats;
    }

    private static List<string> Split(string? joined) => PersonaContext.SplitCodes(joined);

    private static DateTime Min(DateTime a, DateTime b) => a < b ? a : b;

    /// <summary>A few hours to a day after <paramref name="previous"/>, always in daytime (08:00–21:59).</summary>
    private static DateTime NextReplyTime(DateTime previous, string key)
    {
        var h = StableHash(key);
        var next = previous.AddHours(3 + h % 18);
        if (next.Hour < 8) next = next.Date.AddHours(8 + h % 4);
        else if (next.Hour >= 22) next = next.Date.AddDays(1).AddHours(8 + h % 4);
        return next.AddMinutes(h % 60 - next.Minute);
    }

    private static T WithStaffAuthor<T>(this T target, StaffMember? s, Ctx ctx) where T : class
    {
        var name = s?.FirstName ?? "L'équipe du DITEP";
        var role = s is null ? "DITEP " + Quote("Les Crêtes") : GenderedRole(s.Role, s.Gender);
        var trained = s?.DeescalationTrained == true;
        switch (target)
        {
            case ForumReply r:
                r.AuthorName = name; r.AuthorBadge = "pro"; r.AuthorRoleLabel = role;
                r.AuthorAvatarSeed = Fold(name); r.AuthorStaffId = s?.StaffId; r.ValidatedByPro = trained;
                break;
            case ForumPost p:
                p.AuthorName = name; p.AuthorBadge = "pro"; p.AuthorRoleLabel = role;
                p.AuthorAvatarSeed = Fold(name); p.AuthorStaffId = s?.StaffId; p.ValidatedByPro = trained;
                break;
        }
        return target;
    }

    private sealed class Ctx
    {
        public Ctx(VocabFile vocab, List<Incident> incidents, Dictionary<string, ChildProfile> children,
            Dictionary<string, StaffMember> staff, DateTime demoNow)
        {
            Vocab = vocab;
            Incidents = incidents;
            Children = children;
            Staff = staff;
            DemoNow = demoNow;
        }

        public VocabFile Vocab { get; }
        public List<Incident> Incidents { get; }
        public Dictionary<string, ChildProfile> Children { get; }
        public Dictionary<string, StaffMember> Staff { get; }
        public DateTime DemoNow { get; }

        public int? AgeOf(string childId) =>
            Children.TryGetValue(childId, out var c) ? c.AgeAtStart ?? (c.BirthYear is int y ? 2025 - y : null) : null;

        public string PlacePhrase(string placeId) =>
            PlacePhrases.TryGetValue(placeId, out var p) ? p : LowerFirst(Vocab.Simple("LIEU", placeId));

        /// <summary>Staff member who succeeded most often with the strategy in these rows (ties: overall successes, id).</summary>
        public StaffMember? BestStaff(IEnumerable<Incident> rows, string strategy, string? exceptStaffId = null)
        {
            var overall = Incidents.Where(i => i.Outcome == Success && i.ResponderId is not null && Split(i.StrategyCodes).Contains(strategy))
                .GroupBy(i => i.ResponderId!).ToDictionary(g => g.Key, g => g.Count());
            var id = rows.Where(i => i.ResponderId is not null && i.ResponderId != exceptStaffId
                                     && Staff.ContainsKey(i.ResponderId) && Split(i.StrategyCodes).Contains(strategy))
                .GroupBy(i => i.ResponderId!)
                .OrderByDescending(g => g.Count(i => i.Outcome == Success))
                .ThenByDescending(g => overall.GetValueOrDefault(g.Key))
                .ThenByDescending(g => g.Count())
                .ThenBy(g => g.Key, StringComparer.Ordinal)
                .Select(g => g.Key)
                .FirstOrDefault();
            return id is null ? null : Staff[id];
        }

        /// <summary>Staff member who tried the strategy most often in these rows.</summary>
        public StaffMember? MostTriedStaff(IEnumerable<Incident> rows, string strategy)
        {
            var id = rows.Where(i => i.ResponderId is not null && Staff.ContainsKey(i.ResponderId) && Split(i.StrategyCodes).Contains(strategy))
                .GroupBy(i => i.ResponderId!)
                .OrderByDescending(g => g.Count()).ThenBy(g => g.Key, StringComparer.Ordinal)
                .Select(g => g.Key).FirstOrDefault();
            return id is null ? null : Staff[id];
        }

        /// <summary>"Avec un enfant de 7 ans, dans la cour : apaisé en 10 minutes." from a matching calmed incident.</summary>
        public string? Example(IEnumerable<Incident> rows, string strategy, HashSet<string> used)
        {
            var i = rows.Where(x => x.Outcome == Success && Split(x.StrategyCodes).Contains(strategy))
                .OrderBy(x => used.Contains(x.IncidentCode))
                .ThenByDescending(x => x.DurationMinutes is not null && x.PlaceId is not null)
                .ThenBy(x => x.IncidentCode, StringComparer.Ordinal)
                .FirstOrDefault();
            if (i is null) return null;
            used.Add(i.IncidentCode);
            var age = AgeOf(i.ChildId);
            var female = Children.TryGetValue(i.ChildId, out var c) && string.Equals(c.Sex, "F", StringComparison.OrdinalIgnoreCase);
            var who = age is null
                ? (female ? "une enfant" : "un enfant")
                : $"{(female ? "une" : "un")} {ChildNoun(age)} de {age} ans";
            var where = i.PlaceId is null ? string.Empty : ", " + PlacePhrase(i.PlaceId);
            var calmed = female ? "apaisée" : "apaisé";
            var how = i.DurationMinutes is int m
                ? $"{calmed} en {m} minute{(m > 1 ? "s" : string.Empty)}"
                : $"{calmed} sans que ça éclate";
            return $"Avec {who}{where}{Thin}: {how}.";
        }
    }

    // ------------------------------------------------------------------
    // Seed files
    // ------------------------------------------------------------------

    private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNameCaseInsensitive = true };

    private sealed class ExtraFileJson
    {
        public List<ExtraPostJson> Posts { get; set; } = new();
        public Dictionary<string, OverrideJson> Overrides { get; set; } = new();
    }

    private sealed class ExtraPostJson
    {
        public string Topic { get; set; } = string.Empty;
        public string? TriggerCode { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Body { get; set; } = string.Empty;
        public AuthorJson Author { get; set; } = new();
        public int DaysBeforeDemoNow { get; set; }
        public string? Time { get; set; }
        public int Likes { get; set; }
        public bool ValidatedByPro { get; set; }
        public List<ExtraReplyJson> Replies { get; set; } = new();
    }

    private sealed class ExtraReplyJson
    {
        public AuthorJson Author { get; set; } = new();
        public string Text { get; set; } = string.Empty;
        public string? StrategyCode { get; set; }
        public int Likes { get; set; }
        public bool ValidatedByPro { get; set; }
        public int DaysBeforeDemoNow { get; set; }
        public string? Time { get; set; }
    }

    private sealed class AuthorJson
    {
        public string Name { get; set; } = string.Empty;
        public string Badge { get; set; } = "parent";
        public string? RoleLabel { get; set; }
        public string? AvatarSeed { get; set; }
        public string? StaffId { get; set; }
    }

    private sealed class OverrideJson
    {
        public string? Title { get; set; }
        public string? Body { get; set; }
    }

    private static ExtraFileJson LoadExtra(string path) =>
        File.Exists(path)
            ? JsonSerializer.Deserialize<ExtraFileJson>(File.ReadAllText(path), JsonOptions) ?? new ExtraFileJson()
            : new ExtraFileJson();

    /// <summary>The bits of vocab-fr.json the seeder needs (plain labels, polarity, forum topic).</summary>
    private sealed class VocabFile
    {
        private readonly Dictionary<string, Dictionary<string, JsonElement>> _families = new(StringComparer.OrdinalIgnoreCase);

        public static VocabFile Load(string path)
        {
            var v = new VocabFile();
            if (!File.Exists(path)) return v;
            using var doc = JsonDocument.Parse(File.ReadAllText(path));
            foreach (var fam in doc.RootElement.EnumerateObject())
            {
                if (fam.Value.ValueKind != JsonValueKind.Object) continue;
                var entries = new Dictionary<string, JsonElement>(StringComparer.OrdinalIgnoreCase);
                foreach (var e in fam.Value.EnumerateObject())
                    if (e.Value.ValueKind == JsonValueKind.Object) entries[e.Name] = e.Value.Clone();
                v._families[fam.Name] = entries;
            }
            return v;
        }

        private string? Get(string family, string? code, string prop) =>
            code is not null && _families.TryGetValue(family, out var f) && f.TryGetValue(code, out var e)
            && e.TryGetProperty(prop, out var p) && p.ValueKind == JsonValueKind.String
                ? p.GetString()
                : null;

        public string Simple(string family, string code) => Get(family, code, "simple") ?? code;
        public string? Polarity(string code) => Get("DESESCALADE", code, "polarity");
        public string? Topic(string? code) => Get("DECLENCHEUR", code, "topic");
    }
}
