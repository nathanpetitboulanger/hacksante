/**
 * Relais guidance engine — exact TypeScript mirror of backend/app/engine/guidance.py
 * (docs/02-technical.md §5). Pure and deterministic; runs offline in Mode Relais.
 * Any change here must be made in the Python file too: shared/engine_cases.json
 * runs against both (pytest + vitest).
 */

export type Level = 'yellow' | 'orange' | 'red';
export type Lien = 'yes' | 'no';

export interface EngineInput {
  age_band?: string | null; // "4-6" | "7-10" | "11-14" | "15-18"
  level?: Level | null;
  lien?: Lien | null;
  setting?: string | null; // transport | home | institution | camp | outdoor
  vehicle_moving?: boolean;
  child_id?: string | null;
  already_shown?: string[];
  no_effect?: string[];
}

export interface LibraryCard {
  key: string;
  text: string;
  subline?: string | null;
  icon?: string | null;
  levels?: string[];
  lien?: string | null; // yes | no | any
  age_bands?: string[];
  settings?: string[];
  tags?: string[];
  conflicts_with?: string[];
  source?: string | null;
  source_ref?: string | null;
  status?: string;
  weight?: number;
  [k: string]: unknown;
}

export interface Soother {
  key?: string;
  text: string;
  icon?: string | null;
  subline?: string | null;
  tags?: string[];
  conflicts_with?: string[];
  weight?: number;
  [k: string]: unknown;
}

export type AvoidItem = string | { text?: string; tags?: string[]; tag?: string; key?: string; [k: string]: unknown };

export interface ChildCard {
  first_name?: string | null;
  link_signal?: string | null;
  soothers?: (Soother | string)[];
  avoid?: AvoidItem[];
  [k: string]: unknown;
}

export type Stats = Record<string, { tried?: number; helped?: number }>;
export interface DayContext {
  level?: string | null;
  tags?: string[];
}

export interface GuidanceItem {
  key: string;
  text: string;
  subline: string | null;
  icon: string | null;
  why: string;
  source: string | null;
}

export interface EngineOutput {
  next: GuidanceItem | null;
  alternates: GuidanceItem[];
  safety: { active: boolean; reason: 'danger' | 'no_lien' | null; numbers: string[] };
  adult_care: GuidanceItem | null;
  link_signal: string;
}

export interface Tip {
  id: string | number;
  text: string;
  author_badge?: string | null;
  levels?: string[];
  age_bands?: string[];
  settings?: string[];
  conflicts_with?: string[];
  source_url?: string | null;
  status?: string;
  helped_count?: number;
  [k: string]: unknown;
}

export const SAFETY_TAG = 'safety';
export const ADULT_CARE_TAG = 'adult_care';
export const PULL_OVER_KEY = 'pull_over';
export const FALLBACK_KEY = 'call_referent';
export const TIP_PROMOTION_MIN_HELPED = 5;
export const EMERGENCY_NUMBERS = ['15', '17', '112'];
export const DEFAULT_LINK_SIGNAL = 'Il/elle vous regarde encore ?';

export const AGE_LABELS: Record<string, string> = {
  '4-6': '4–6 ans',
  '7-10': '7–10 ans',
  '11-14': '11–14 ans',
  '15-18': '15–18 ans',
};
export const SETTING_LABELS: Record<string, string> = {
  transport: 'transport',
  home: 'domicile',
  institution: 'structure',
  camp: 'séjour',
  outdoor: 'extérieur',
};
export const CONTEXT_TAG_MAP: Record<string, string[]> = {
  nuit_difficile: ['sensory', 'low_demand', 'rest'],
  douleur_malade: ['sensory', 'low_demand', 'rest'],
  changement_routine: ['predictability', 'explain'],
  evenement_familial: ['low_demand', 'presence', 'validation'],
  traitement_modifie: ['low_demand', 'sensory'],
  deja_crise: ['distance', 'low_demand', 'space'],
};
export const CONTEXT_LABELS: Record<string, string> = {
  nuit_difficile: 'nuit difficile signalée ce matin',
  douleur_malade: 'douleur ou maladie signalée',
  changement_routine: 'changement de routine signalé',
  evenement_familial: 'événement familial signalé',
  traitement_modifie: 'traitement modifié signalé',
  deja_crise: "déjà une crise aujourd'hui",
};

const has = (o: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(o, k);

function list<T = string>(v: unknown): T[] {
  return Array.isArray(v) ? [...(v as T[])] : [];
}

function isNum(v: unknown): v is number {
  return typeof v === 'number';
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function matches(values: string[], wanted: string | null | undefined): boolean {
  if (wanted == null || values.length === 0 || values.includes('any')) return true;
  return values.includes(wanted);
}

function statusOf(c: LibraryCard): unknown {
  return has(c, 'status') ? c.status : 'validated';
}

function cardMatches(
  c: LibraryCard,
  level: string,
  lien: string | null | undefined,
  ageBand: string | null | undefined,
  setting: string | null | undefined,
): boolean {
  if (statusOf(c) !== 'validated') return false;
  if (!list(c.levels).includes(level)) return false;
  const cardLien = c.lien || 'any';
  if (lien != null && cardLien !== 'any' && cardLien !== lien) return false;
  if (!matches(list(c.age_bands), ageBand)) return false;
  if (!matches(list(c.settings), setting)) return false;
  return true;
}

function avoidTags(card: ChildCard | null | undefined): string[] {
  const out: string[] = [];
  if (!card) return out;
  for (const a of list<AvoidItem>(card.avoid)) {
    let tags: string[];
    if (typeof a === 'string') {
      tags = [a];
    } else if (isObj(a)) {
      tags = list(a.tags);
      for (const f of ['tag', 'key']) {
        if (typeof a[f] === 'string') tags.push(a[f] as string);
      }
    } else {
      tags = [];
    }
    for (const t of tags) if (!out.includes(t)) out.push(t);
  }
  return out;
}

function soothersOf(card: ChildCard | null | undefined): (Soother & { key: string })[] {
  const out: (Soother & { key: string })[] = [];
  if (!card) return out;
  list<Soother | string>(card.soothers).forEach((s, i) => {
    if (typeof s === 'string') {
      out.push({ key: 's' + String(i), text: s });
    } else if (isObj(s) && s.text) {
      const item = { ...s } as Soother & { key: string };
      if (!item.key) item.key = 's' + String(i);
      out.push(item);
    }
  });
  return out;
}

function toInt(v: unknown): number {
  return Math.trunc(Number(v || 0));
}

function stat(stats: Stats | null | undefined, key: string): [number, number] {
  const s = (stats || {})[key] || {};
  return [toInt(s.tried), toInt(s.helped)];
}

function generalWhy(c: LibraryCard, ageBand: string | null | undefined, setting: string | null | undefined): string {
  if (c.source === 'tip') {
    const parts = ["Savoir d'expérience"];
    if (c.subline) parts.push(c.subline);
    return parts.join(' · ');
  }
  const parts = ['Recommandation générale'];
  if (ageBand != null && has(AGE_LABELS, ageBand)) parts.push(AGE_LABELS[ageBand]);
  if (setting != null && has(SETTING_LABELS, setting)) parts.push(SETTING_LABELS[setting]);
  return parts.join(' · ');
}

function item(
  c: { key?: string; text: string; subline?: string | null; icon?: string | null; source?: string | null },
  why: string,
  key?: string,
  source?: string,
): GuidanceItem {
  return {
    key: key !== undefined ? key : (c.key as string),
    text: c.text,
    subline: c.subline ?? null,
    icon: c.icon ?? null,
    why,
    source: source !== undefined ? source : (c.source ?? null),
  };
}

/** Validated tips with helped_count >= 5 become pool cards (key 'tip:<id>'). */
export function tipsToCards(tips: Tip[] | null | undefined): LibraryCard[] {
  const out: LibraryCard[] = [];
  for (const t of tips || []) {
    if (t.status !== 'validated' || toInt(t.helped_count) < TIP_PROMOTION_MIN_HELPED) continue;
    out.push({
      key: 'tip:' + String(t.id),
      text: t.text,
      subline: t.author_badge ?? null,
      icon: '💡',
      levels: list(t.levels),
      lien: 'any',
      age_bands: list(t.age_bands),
      settings: list(t.settings),
      tags: ['tip'],
      conflicts_with: list(t.conflicts_with),
      source: 'tip',
      source_ref: t.source_url ?? null,
      status: 'validated',
      // 1.0 .. 3.0 depending on how many adults it helped
      weight: 1 + Math.min(toInt(t.helped_count), 20) / 10,
    });
  }
  return out;
}

export function decide(
  input: EngineInput,
  library: LibraryCard[],
  card: ChildCard | null = null,
  stats: Stats | null = null,
  context: DayContext | null = null,
): EngineOutput {
  const inp = input || {};
  const level = inp.level || 'yellow';
  const lien = inp.lien;
  const ageBand = inp.age_band;
  const setting = inp.setting;
  const excluded: string[] = [];
  for (const k of [...list(inp.already_shown), ...list(inp.no_effect)]) {
    if (!excluded.includes(k)) excluded.push(k);
  }

  // 1. Safety override
  const safetyActive = level === 'red' || lien === 'no';
  const reason = level === 'red' ? 'danger' : lien === 'no' ? 'no_lien' : null;
  const safety = {
    active: safetyActive,
    reason: reason as EngineOutput['safety']['reason'],
    numbers: safetyActive ? [...EMERGENCY_NUMBERS] : [],
  };

  const validated = library.filter((c) => statusOf(c) === 'validated');
  const byKey: Record<string, LibraryCard> = {};
  for (const c of validated) if (!has(byKey, c.key)) byKey[c.key] = c;

  // 2. Candidate pool
  let pool = validated.filter(
    (c) =>
      !list(c.tags).includes(ADULT_CARE_TAG) &&
      c.key !== PULL_OVER_KEY &&
      cardMatches(c, level, lien, ageBand, setting),
  );
  if (safetyActive) pool = pool.filter((c) => list(c.tags).includes(SAFETY_TAG));

  // 3. Child layer
  const firstName = (card || {}).first_name || 'cet enfant';
  const avoid = avoidTags(card);
  const soothers = safetyActive ? [] : soothersOf(card);
  const sootherKeys = soothers.map((s) => s.key);
  pool = pool.filter(
    (c) => !list(c.conflicts_with).some((t) => avoid.includes(t)) && !sootherKeys.includes(c.key),
  );

  const ctxTags = list((context || {}).tags);
  const contextReason = (cardTags: string[]): string | null => {
    for (const t of ctxTags) {
      const boosted = [t, ...(has(CONTEXT_TAG_MAP, t) ? CONTEXT_TAG_MAP[t] : [])];
      if (boosted.some((b) => cardTags.includes(b))) return has(CONTEXT_LABELS, t) ? CONTEXT_LABELS[t] : t;
    }
    return null;
  };

  // 4. Score
  const scored: { score: number; key: string; item: GuidanceItem }[] = [];
  soothers.forEach((s, i) => {
    const key = 'child:' + s.key;
    if (excluded.includes(key) || excluded.includes(s.key)) return;
    if (list(s.conflicts_with).some((t) => avoid.includes(t))) return;
    const [tried, helped] = stat(stats, s.key);
    const rate = (helped + 1) / (tried + 2);
    const ctx = contextReason(list(s.tags));
    const base = isNum(s.weight) ? s.weight : 2 - 0.1 * i;
    const score = base + 2 * 1 + 1.5 * rate + 0.5 * (ctx ? 1 : 0);
    const parts = ['Spécifique à ' + firstName];
    if (tried > 0) parts.push('a aidé ' + String(helped) + ' fois sur ' + String(tried));
    if (ctx) parts.push('Retenu car : ' + ctx);
    scored.push({ score, key, item: item(s, parts.join(' · '), key, 'child_card') });
  });

  for (const c of pool) {
    if (excluded.includes(c.key)) continue;
    const [tried, helped] = stat(stats, c.key);
    const rate = (helped + 1) / (tried + 2);
    const ctx = contextReason(list(c.tags));
    const base = isNum(c.weight) ? c.weight : 1;
    const score = base + 2 * 0 + 1.5 * rate + 0.5 * (ctx ? 1 : 0);
    const parts = [generalWhy(c, ageBand, setting)];
    if (tried > 0) parts.push('a aidé ' + String(helped) + ' fois sur ' + String(tried));
    if (ctx) parts.push('Retenu car : ' + ctx);
    scored.push({ score, key: c.key, item: item(c, parts.join(' · ')) });
  }

  // 5. Sort (score desc, key asc), pin pull_over if the vehicle is moving
  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  });
  let items = scored.map((x) => x.item);

  if (setting === 'transport' && inp.vehicle_moving && has(byKey, PULL_OVER_KEY) && !excluded.includes(PULL_OVER_KEY)) {
    const pinned = item(byKey[PULL_OVER_KEY], "Véhicule en mouvement : d'abord s'arrêter");
    items = [pinned, ...items.filter((it) => it.key !== PULL_OVER_KEY)];
  }

  if (items.length === 0 && has(byKey, FALLBACK_KEY) && !excluded.includes(FALLBACK_KEY)) {
    items = [item(byKey[FALLBACK_KEY], "Il est temps d'appeler un humain")];
  }

  const next = items.length ? items[0] : null;
  const alternates = items.slice(1, 3);

  // 6. Adult care every 3 steps (step = number of instructions already handled + 1)
  const step = excluded.length + 1;
  let adultCare: GuidanceItem | null = null;
  if (step % 3 === 0) {
    const acPool = validated.filter(
      (c) => list(c.tags).includes(ADULT_CARE_TAG) && cardMatches(c, level, null, ageBand, setting),
    );
    const w = (c: LibraryCard) => (isNum(c.weight) ? c.weight : 1);
    acPool.sort((a, b) => {
      if (w(a) !== w(b)) return w(b) - w(a);
      return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    });
    if (acPool.length) {
      const c = acPool[(Math.floor(step / 3) - 1) % acPool.length];
      adultCare = item(c, "Pour vous, l'adulte : vous comptez aussi");
    }
  }

  const linkSignal = (card || {}).link_signal || DEFAULT_LINK_SIGNAL;

  return { next, alternates, safety, adult_care: adultCare, link_signal: linkSignal };
}
