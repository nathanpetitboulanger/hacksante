// TEMPORARY minimal stand-in for src/engine/guidance.ts (owned by worker `engine`).
// Only used when that file is absent (see ./engine.ts). Same signature, simplified scoring.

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
  link_signal?: string;
}

export interface EngineInput {
  age_band?: string | null;
  level?: 'yellow' | 'orange' | 'red' | null;
  lien?: 'yes' | 'no' | null;
  setting?: string | null;
  vehicle_moving?: boolean;
  child_id?: string | null;
  already_shown?: string[];
  no_effect?: string[];
}

type AnyCard = Record<string, any>;
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const ok = (vals: string[], w?: string | null) => !w || vals.length === 0 || vals.includes('any') || vals.includes(w);

export function decide(
  input: EngineInput,
  library: AnyCard[],
  card: AnyCard | null = null,
  stats: Record<string, { tried?: number; helped?: number }> | null = null,
  _context: AnyCard | null = null,
): EngineOutput {
  const level = input.level || 'yellow';
  const safe = level === 'red' || input.lien === 'no';
  const excl = new Set([...(input.already_shown ?? []), ...(input.no_effect ?? [])]);
  const avoid = new Set(arr(card?.avoid).flatMap((a) => (typeof a === 'string' ? [a] : [...arr(a.tags), a.tag, a.key].filter(Boolean))));
  const lib = library.filter((c) => (c.status ?? 'validated') === 'validated');
  const items: GuidanceItem[] = [];
  const mk = (c: AnyCard, why: string, key = c.key, source = c.source ?? null): GuidanceItem => ({
    key,
    text: c.text,
    subline: c.subline ?? null,
    icon: c.icon ?? null,
    why,
    source,
  });

  const pull = lib.find((c) => c.key === 'pull_over');
  if (input.setting === 'transport' && input.vehicle_moving && pull && !excl.has('pull_over'))
    items.push(mk(pull, "Véhicule en mouvement : d'abord s'arrêter"));

  if (!safe)
    arr(card?.soothers).forEach((s, i) => {
      const o = typeof s === 'string' ? { key: `s${i}`, text: s } : { key: `s${i}`, ...s };
      const key = `child:${o.key}`;
      if (excl.has(key) || !o.text) return;
      const st = stats?.[o.key];
      items.push(
        mk(o, `Spécifique à ${card?.first_name ?? 'cet enfant'}${st?.tried ? ` · a aidé ${st.helped ?? 0} fois sur ${st.tried}` : ''}`, key, 'child_card'),
      );
    });

  lib
    .filter(
      (c) =>
        c.key !== 'pull_over' &&
        !arr(c.tags).includes('adult_care') &&
        (!safe || arr(c.tags).includes('safety')) &&
        arr(c.levels).includes(level) &&
        (!input.lien || !c.lien || c.lien === 'any' || c.lien === input.lien) &&
        ok(arr(c.age_bands), input.age_band) &&
        ok(arr(c.settings), input.setting) &&
        !arr(c.conflicts_with).some((t) => avoid.has(t)) &&
        !excl.has(c.key),
    )
    .sort((a, b) => (b.weight ?? 1) - (a.weight ?? 1))
    .forEach((c) => items.push(mk(c, 'Recommandation générale')));

  const step = excl.size + 1;
  const ac = step % 3 === 0 ? lib.find((c) => arr(c.tags).includes('adult_care')) : undefined;
  return {
    next: items[0] ?? null,
    alternates: items.slice(1, 3),
    safety: { active: safe, reason: level === 'red' ? 'danger' : input.lien === 'no' ? 'no_lien' : null, numbers: safe ? ['15', '17', '112'] : [] },
    adult_care: ac ? mk(ac, "Pour vous, l'adulte : vous comptez aussi") : null,
    link_signal: card?.link_signal || 'Il/elle vous regarde encore ?',
  };
}

export function tipsToCards(_tips: unknown[]): AnyCard[] {
  return [];
}
