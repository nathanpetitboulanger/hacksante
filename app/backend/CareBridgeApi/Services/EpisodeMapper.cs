using System.Globalization;
using CareBridgeApi.Contracts;
using CareBridgeApi.Models;

namespace CareBridgeApi.Services;

/// <summary>
/// Incident → <see cref="EpisodeDto"/> with the audience rules of spec §3.3: the driver never gets the narrative,
/// the child's words or GPS points; staffing fields are only for the referent's expert view.
/// </summary>
public sealed class EpisodeMapper
{
    private readonly ChildFacts _f;
    private readonly Vocab _vocab;
    private readonly PersonaContext _persona;
    private readonly IClock _clock;

    public EpisodeMapper(ChildFacts facts, Vocab vocab, PersonaContext persona, IClock clock)
    {
        _f = facts;
        _vocab = vocab;
        _persona = persona;
        _clock = clock;
    }

    public const string OffSiteCode = "HORS_DITEP";

    public EpisodeDto Map(Incident i)
    {
        var date = ChildFacts.DateOf(i);
        var slot = ChildFacts.SlotOf(i);
        var helped = ChildFacts.IsCalmed(i);
        var transport = _persona.IsTransport;

        var dto = new EpisodeDto
        {
            Id = i.IncidentId,
            Code = i.IncidentCode,
            Date = date,
            Time = i.IncidentDate.ToString("HH:mm", CultureInfo.InvariantCulture),
            WeekdayLabel = Fr.Weekday(date),
            Slot = slot,
            Place = PlaceOf(i),
            Source = string.IsNullOrEmpty(i.Source) ? "EXCEL" : i.Source,
            Trigger = string.IsNullOrEmpty(i.TriggerCode) ? null : _f.GCode(_vocab, i.TriggerCode!, "DECLENCHEUR"),
            Signs = ChildFacts.Codes(i.SignCodes).Select(c => _f.GCode(_vocab, c, "SIGNE_PRECURSEUR")).ToList(),
            Tried = ChildFacts.Codes(i.StrategyCodes).Select(c =>
            {
                var code = _f.GCode(_vocab, c, "DESESCALADE");
                return new TriedCodeDto { Code = code.Code, Label = code.Label, Icon = code.Icon, Helped = helped };
            }).ToList(),
            Outcome = OutcomeOf(i),
            Type = string.IsNullOrEmpty(i.ViolenceType)
                ? new CodeDto { Code = "", Label = "Non précisé" }
                : _f.GCode(_vocab, i.ViolenceType!, "TYPE_VIOLENCE"),
            Minutes = i.DurationMinutes,
            Gravity = i.Gravity ?? 0,
            Summary = Summary(i),
            Narrative = transport ? null : i.Description,
            ChildWords = transport ? null : NullIfEmpty(i.ChildWords),
            Responder = ResponderOf(i),
            FamilyInformed = i.FamilyInformed ?? false,
            Lat = transport ? null : i.Lat,
            Lng = transport ? null : i.Lng,
            Pro = _vocab.IsExpert && !transport ? Pro(i) : null,
            Reviewed = i.ReviewedAt is DateTime at && !string.IsNullOrEmpty(i.ReviewedBy)
                ? new EpisodeReviewDto { By = i.ReviewedBy!, At = at, Corrected = i.ReviewCorrected }
                : null,
        };
        return dto;
    }

    public CodeDto PlaceOf(Incident i)
    {
        if (!string.IsNullOrEmpty(i.PlaceId)) return _vocab.Place(i.PlaceId!);
        return new CodeDto
        {
            Code = OffSiteCode,
            Label = string.IsNullOrWhiteSpace(i.PlaceLabel) ? "Hors du DITEP" : i.PlaceLabel!,
            Icon = string.Equals(i.PlaceLabel, "Maison", StringComparison.OrdinalIgnoreCase) ? "house" : "map-pin",
        };
    }

    public ToneCodeDto OutcomeOf(Incident i)
    {
        var code = string.IsNullOrEmpty(i.Outcome) ? "" : i.Outcome!;
        var e = _vocab.Find(code, "EVOLUTION");
        return new ToneCodeDto
        {
            Code = code,
            Label = e is null ? "Non précisé" : Fr.Gender(_vocab.IsExpert ? e.Label : e.Simple, _f.Sex),
            Icon = e?.Icon,
            Tone = e?.Tone ?? "neutral",
        };
    }

    public ResponderDto? ResponderOf(Incident i)
    {
        if (!string.IsNullOrEmpty(i.ResponderId) && _f.Staff.TryGetValue(i.ResponderId!, out var s))
            return new ResponderDto { FirstName = s.FirstName, RoleLabel = _vocab.Role(s.Role, s.Gender), KnowsChild = i.ResponderKnowsChild ?? false };

        if (!string.IsNullOrWhiteSpace(i.ResponderLabel))
        {
            // "Nadia (sa maman)" → Nadia · Sa maman
            var label = i.ResponderLabel!.Trim();
            var open = label.IndexOf('(');
            var name = open > 0 ? label[..open].Trim() : label;
            var role = open > 0 ? label[(open + 1)..].TrimEnd(')', ' ') : (i.RecordedByRole ?? "");
            return new ResponderDto { FirstName = name, RoleLabel = Fr.UpperFirst(role), KnowsChild = i.ResponderKnowsChild ?? true };
        }

        if (string.Equals(i.RecordedByRole, "PARENT", StringComparison.OrdinalIgnoreCase))
        {
            var parent = _f.ParentPersonas.FirstOrDefault();
            var contact = parent is null ? null : _f.Circle.FirstOrDefault(c => c.PersonaId == parent.PersonaId);
            if (parent is not null)
                return new ResponderDto { FirstName = parent.FirstName, RoleLabel = contact?.Relation ?? parent.RoleLabel, KnowsChild = true };
            return new ResponderDto { FirstName = "Un parent", RoleLabel = "Famille", KnowsChild = true };
        }
        return null;
    }

    /// <summary>One plain sentence from the fields: "Mardi 30 juin, à midi, dans la cour : un moment de tension, apaisé en 3 minutes avec Olivier."</summary>
    public string Summary(Incident i)
    {
        var date = ChildFacts.DateOf(i);
        var slot = ChildFacts.SlotOf(i);
        var today = _clock.Today;

        var moment = ChildFacts.AtDitep(i) ? Fr.SlotWhen(slot) : Fr.TimeOfDay(slot);
        string when = date == today ? Fr.TodayWhen(slot)
            : date == today.AddDays(-1) ? $"Hier, {moment}"
            : $"{Fr.UpperFirst(Fr.Date(date, today.Year))}, {moment}";

        string where;
        if (!string.IsNullOrEmpty(i.PlaceId))
        {
            var simple = _vocab.Find(i.PlaceId, "LIEU")?.Simple ?? i.PlaceId!;
            where = Fr.LowerFirst(simple);
        }
        else if (string.Equals(i.PlaceLabel, "Maison", StringComparison.OrdinalIgnoreCase)) where = "à la maison";
        else if (!string.IsNullOrWhiteSpace(i.PlaceLabel))
        {
            var p = Fr.LowerFirst(i.PlaceLabel!.Trim());
            // Journal chips such as "Dans la voiture", "Dehors" or "Chez Mamie Jo" already read as a place phrase.
            var hasPreposition = new[] { "dans ", "chez ", "à ", "au ", "aux ", "en ", "sur ", "devant " }
                .Any(prefix => p.StartsWith(prefix, StringComparison.Ordinal)) || p == "dehors";
            where = hasPreposition ? p : "aeiouyéèêàâîôh".Contains(p[0]) ? "à l’" + p : "au " + p;
        }
        else where = "";

        var minutes = i.DurationMinutes;
        var who = ResponderOf(i);
        var withWho = who is not null && !string.IsNullOrEmpty(who.FirstName) && who.FirstName != "Un parent" ? $" avec {who.FirstName}" : "";
        var e = Fr.E(_f.Sex);

        string what = i.Outcome switch
        {
            ChildFacts.Calmed => minutes is int m
                ? $"un moment de tension, apaisé{e} en {Fr.Plural(m, "minute")}{withWho}"
                : $"un moment de tension, apaisé{e}{withWho}",
            ChildFacts.NoHarmCrisis => minutes is int m2
                ? $"une crise, sans blessure ni casse ({Fr.Plural(m2, "minute")})"
                : "une crise, sans blessure ni casse",
            ChildFacts.BrokeOut => CrisisPhrase(i, minutes),
            _ => "un moment difficile",
        };

        var head = string.IsNullOrEmpty(where) ? when : $"{when}, {where}";
        return $"{head} : {what}.";
    }

    private string CrisisPhrase(Incident i, int? minutes)
    {
        var type = string.IsNullOrEmpty(i.ViolenceType) ? null : _vocab.Find(i.ViolenceType, "TYPE_VIOLENCE")?.Simple;
        var phrase = "la crise a éclaté";
        if (type is not null) phrase += $" ({Fr.Gender(Fr.LowerFirst(type), _f.Sex)})";
        if (minutes is int m) phrase += $", {Fr.Plural(m, "minute")}";
        return phrase;
    }

    /// <summary>Every remaining Excel column for the expert view, keyed by the French column name.</summary>
    private Dictionary<string, string?> Pro(Incident i)
    {
        static string? B(bool? b) => b is null ? null : b.Value ? "OUI" : "NON";
        static string? N(int? n) => n?.ToString(CultureInfo.InvariantCulture);
        var referent = _persona.IsReferent;

        var pro = new Dictionary<string, string?>
        {
            ["id_incident"] = i.IncidentCode,
            ["activite_en_cours"] = NullIfEmpty(i.Context),
            ["nb_jeunes_dans_groupe"] = N(i.GroupSize),
            ["id_pro_premier_intervenant"] = i.ResponderId,
            ["role_premier_intervenant"] = i.RecordedByRole,
            ["pro_connait_jeune"] = B(i.ResponderKnowsChild),
            ["delai_signes_acte_min"] = N(i.SignsToActMinutes),
            ["desescalade_tentee"] = B(i.DeescalationAttempted),
            ["cible"] = i.Target,
            ["passage_a_lacte"] = B(i.ActingOut),
            ["contenance_mesures"] = string.Join(" ; ", ChildFacts.Codes(i.ContainmentCodes).Select(c => _vocab.Label(c, "CONTENANCE"))) is { Length: > 0 } con ? con : null,
            ["recours_contenance_physique"] = B(i.PhysicalContainment),
            ["duree_contenance_physique_min"] = N(i.PhysicalContainmentMinutes),
            ["gravite"] = N(i.Gravity),
            ["blessure_jeune"] = i.ChildInjury,
            ["blessure_pair"] = i.PeerInjury,
            ["blessure_professionnel"] = i.StaffInjury,
            ["degats_materiels"] = i.PropertyDamage,
            ["soins"] = i.Care,
            ["intervention_exterieure"] = string.IsNullOrEmpty(i.ExternalIntervention) ? null : _vocab.Label(i.ExternalIntervention, "INTERVENTION_EXTERIEURE"),
            ["debriefing_equipe"] = B(i.TeamDebrief),
            ["delai_debriefing_equipe_j"] = N(i.TeamDebriefDelayDays),
            ["debriefing_jeune"] = B(i.ChildDebrief),
            ["delai_debriefing_jeune_j"] = N(i.ChildDebriefDelayDays),
            ["decision_cadre"] = string.IsNullOrEmpty(i.ManagerDecision) ? null : _vocab.Label(i.ManagerDecision, "DECISION_CADRE"),
            ["ase_informee"] = B(i.AseInformed),
            ["incident_precedent_id"] = i.PreviousIncidentCode,
        };
        if (referent)
        {
            // staffing fields: referent only (§3.3)
            pro["effectif_theorique"] = N(i.StaffPlanned);
            pro["effectif_present"] = N(i.StaffPresent);
            pro["fei_remplie"] = B(i.IncidentReportFiled);
            pro["decision_cadre"] = i.ManagerDecision;
        }
        return pro.Where(kv => kv.Value is not null).ToDictionary(kv => kv.Key, kv => kv.Value);
    }

    private static string? NullIfEmpty(string? s) => string.IsNullOrWhiteSpace(s) ? null : s;
}
