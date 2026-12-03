"""Generate docs/data/excel-schema.json: per-sheet schema, vocabularies and counts of the official dataset."""
import sys, json, re, collections, openpyxl
src, out = sys.argv[1], sys.argv[2]
wb = openpyxl.load_workbook(src, data_only=True)
def rows(name):
    ws = wb[name]; it = ws.iter_rows(values_only=True); h = list(next(it))
    return h, [dict(zip(h, r)) for r in it if any(c is not None for c in r)]
_, dic = rows('dictionnaire')
desc = {(d['table'], d['champ']): (d['description'], d['valeurs_ou_remarques']) for d in dic}
FREE = {'contexte_familial','recit_libre','besoins','fragilites','facteurs_protecteurs','antecedents_documentes','description','parole_du_jeune_debrief','diagnostic_fonctionnel','diagnostics_poses','hypotheses_diagnostiques','fratrie','rythme','particularites','caracteristiques','libelle','nom','prenom_fictif','motif'}
MULTI = {'jours_presence','nuits_internat','declencheurs_connus','signes_precurseurs_connus','strategies_efficaces_connues','strategies_a_eviter_connues','signes_precurseurs_observes','techniques_desescalade','contenance_mesures'}
res = {'source': 'Ditep_Defi2_jeu_de_donnees_v2.xlsx', 'note': 'All cells are stored as text in the workbook; "kind" is the logical type to parse into. Missing values are intentional (see LISEZMOI).', 'sheets': {}}
for ws in wb.worksheets:
    name = ws.title
    if name == 'LISEZMOI':
        res['sheets'][name] = {'rows': ws.max_row, 'kind': 'readme', 'text': [r[0] for r in ws.iter_rows(values_only=True) if r[0]]}
        continue
    h, rs = rows(name)
    cols = []
    for c in h:
        nn = [str(r[c]) for r in rs if r[c] is not None]
        cnt = collections.Counter()
        for v in nn:
            if c in MULTI:
                for p in v.split(';'): cnt[p.strip()] += 1
            else: cnt[v] += 1
        if c in MULTI: kind = 'code_list(;)'
        elif c in FREE: kind = 'text'
        elif nn and all(re.fullmatch(r'\d{4}-\d{2}-\d{2}', v) for v in nn): kind = 'date'
        elif nn and all(re.fullmatch(r'\d{2}:\d{2}', v) for v in nn): kind = 'time'
        elif nn and all(re.fullmatch(r'-?\d+', v) for v in nn): kind = 'int'
        elif nn and all(re.fullmatch(r'-?\d+(\.\d+)?', v) for v in nn): kind = 'decimal'
        elif len(cnt) <= 30: kind = 'enum'
        else: kind = 'id' if c.startswith('id_') or c.endswith('_id') else 'text'
        col = {'name': c, 'kind': kind, 'non_null': len(nn), 'distinct': len(cnt)}
        d = desc.get((name, c))
        if d:
            col['description'] = d[0]
            if d[1]: col['remarks'] = d[1]
        if kind in ('enum', 'code_list(;)') or (kind == 'int' and len(cnt) <= 12):
            col['values'] = dict(cnt.most_common())
        elif kind in ('int', 'decimal'):
            nums = [float(v) for v in nn]; col['min'] = min(nums); col['max'] = max(nums)
        elif kind in ('date', 'time', 'id'):
            col['min'] = min(nn); col['max'] = max(nn)
        elif kind == 'text' and len(cnt) <= 20:
            col['values'] = dict(cnt.most_common())
        else:
            col['examples'] = list(cnt.keys())[:3]
        cols.append(col)
    res['sheets'][name] = {'rows': len(rs), 'columns': cols, 'example_row': {k: v for k, v in rs[0].items()}}
res['relationships'] = [
    'jeunes.id_unite -> unites.id_unite', 'jeunes.id_referent -> equipe.id_pro',
    'incidents.id_jeune -> jeunes.id_jeune', 'incidents.id_unite_jeune -> unites.id_unite', 'incidents.lieu_id -> lieux.lieu_id (nullable)',
    'incidents.id_pro_premier_intervenant -> equipe.id_pro', 'incidents.creneau + id_unite_jeune + jour_semaine -> rythme_hebdomadaire(creneau,id_unite,jour)',
    'incidents.incident_precedent_id -> incidents.id_incident (nullable, 4 rows)', 'incidents.date -> calendrier.date',
    'incidents.{declencheur_identifie_equipe,signes_precurseurs_observes,techniques_desescalade,contenance_mesures,type_violence_principal,evolution,gravite,intervention_exterieure,decision_cadre} -> codes.code',
    'jeunes.{declencheurs_connus,signes_precurseurs_connus,strategies_efficaces_connues,strategies_a_eviter_connues} -> codes.code',
    'evenements.id_jeune -> jeunes.id_jeune (nullable)', 'evenements.id_unite -> unites.id_unite (nullable)', 'evenements.date -> calendrier.date',
    'rythme_hebdomadaire.id_unite -> unites.id_unite', 'equipe.unite_affectation -> unites.id_unite | TRANSVERSE | REMPLACEMENT | NUIT_INTERNAT']
json.dump(res, open(out, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print({k: v['rows'] for k, v in res['sheets'].items()})
