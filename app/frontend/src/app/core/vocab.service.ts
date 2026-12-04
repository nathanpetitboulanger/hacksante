import { Injectable, computed, inject } from '@angular/core';
import { Code, Level, Sex, SlotId, Tone } from './api/models';
import { MetaStore } from './meta.store';
import { SessionStore } from './session.store';
import { NNBSP, capitalize, percentFr } from './fr';

/** Words that change with the Formé·e / Non formé·e setting (SPEC §4.9, §7.7). */
const TERMS = {
  deescalate: { novice: 'apaiser', expert: 'désescalade' },
  calmed: { novice: 'apaisé', expert: 'désescalade réussie' },
  brokeOut: { novice: 'la crise a éclaté', expert: 'passage à l’acte' },
  crisisNoHarm: { novice: 'crise, sans blessure ni casse', expert: 'crise sans atteinte' },
  trigger: { novice: 'ce qui déclenche', expert: 'déclencheur' },
  triggers: { novice: 'ce qui déclenche', expert: 'déclencheurs' },
  signs: { novice: 'premiers signes', expert: 'signes précurseurs' },
  helps: { novice: 'ce qui aide', expert: 'stratégies efficaces' },
  avoid: { novice: 'à éviter', expert: 'stratégies à éviter' },
  containment: { novice: 'mettre en sécurité', expert: 'contenance' },
  episode: { novice: 'moment difficile', expert: 'incident' },
  episodes: { novice: 'moments difficiles', expert: 'incidents' },
  file: { novice: 'son dossier', expert: 'dossier de l’usager' },
  incidentReport: { novice: 'signalement', expert: 'FEI' },
  level: { novice: 'Simple', expert: 'Professionnel' },
} as const;

export type TermKey = keyof typeof TERMS;

/** One-word name of each slot, for grid headers and tight places (same in both vocabularies). */
const SLOT_SHORT: Record<SlotId, string> = {
  S1: 'Lever',
  S2: 'Arrivée',
  S3: 'Classe',
  S4: 'Midi',
  S5: 'Après-midi',
  S6: 'Goûter',
  S7: 'Soirée',
  S8: 'Coucher',
  S9: 'Nuit',
};

const LEVELS: Record<Level, { label: string; icon: string; tone: Tone }> = {
  calm: { label: 'Plutôt serein', icon: 'smile', tone: 'calm' },
  watch: { label: 'À surveiller', icon: 'eye', tone: 'watch' },
  tension: { label: 'Moment sensible', icon: 'triangle-alert', tone: 'tension' },
};

export interface Pronouns {
  /** il / elle */
  il: string;
  /** lui / elle (stressed) */
  lui: string;
  /** le / la */
  le: string;
  /** "" / "e" (agreement: fatigué{e}) */
  e: string;
}

/**
 * Labels for codes, slots, places and key terms, following the vocabulary setting:
 * novice → plain `simple` labels, expert → Excel `libelle`. Re-resolves live from /meta,
 * so switching the header chip changes labels without refetching.
 */
@Injectable({ providedIn: 'root' })
export class VocabService {
  private readonly meta = inject(MetaStore);
  private readonly session = inject(SessionStore);

  readonly isExpert = this.session.isExpert;
  readonly levelName = computed(() => this.term('level'));

  /** Label for chip / pill / tag text: same as `label()`, first letter capitalised (Excel labels are lower-case). */
  chipLabel(code: string | Code | null | undefined): string {
    return capitalize(this.label(code));
  }

  /** Label of a code in the current vocabulary. Falls back to the DTO label, then to the code. */
  label(code: string | Code | null | undefined): string {
    if (!code) return '';
    const key = typeof code === 'string' ? code : code.code;
    const fallback = typeof code === 'string' ? code : code.label;
    const entry = this.meta.code(key);
    if (!entry) return fallback;
    return this.session.isExpert() ? entry.label : entry.simple;
  }

  /** Lucide icon name of a code (falls back to the DTO icon, then a neutral icon). */
  icon(code: string | Code | null | undefined): string {
    if (!code) return 'circle-help';
    const key = typeof code === 'string' ? code : code.code;
    return this.meta.code(key)?.icon ?? (typeof code === 'string' ? undefined : code.icon) ?? 'circle-help';
  }

  /** Turnkey action sentence of a strategy/containment code ("Restez près de lui. Calme."). */
  action(code: string): string | undefined {
    return this.meta.code(code)?.action;
  }

  /** "What to say" line of a strategy code, if any. */
  say(code: string): string | undefined {
    return this.meta.code(code)?.say;
  }

  slotLabel(slot: SlotId | string | null | undefined): string {
    const s = this.meta.slot(slot);
    if (!s) return slot ?? '';
    return this.session.isExpert() ? s.label : s.simple;
  }

  /** "Lever", "Midi", "Après-midi"… (falls back to the full label). */
  slotShort(slot: SlotId | string | null | undefined): string {
    return SLOT_SHORT[slot as SlotId] ?? this.slotLabel(slot);
  }

  slotIcon(slot: SlotId | string | null | undefined): string {
    return this.meta.slot(slot)?.icon ?? 'clock';
  }

  placeLabel(placeId: string | null | undefined): string {
    const p = this.meta.place(placeId);
    if (!p) return placeId ?? '';
    return this.session.isExpert() ? p.label : p.simple;
  }

  placeIcon(placeId: string | null | undefined): string {
    return this.meta.place(placeId)?.icon ?? 'map-pin';
  }

  term(key: TermKey): string {
    return TERMS[key][this.session.isExpert() ? 'expert' : 'novice'];
  }

  /** "3 fois sur 3" (novice) · "3/3 · 100 % · n = 3" (expert). */
  count(helped: number, tried: number): string {
    if (this.session.isExpert()) {
      const rate = tried ? percentFr(helped / tried) : '–';
      return `${helped}/${tried} · ${rate} · n${NNBSP}=${NNBSP}${tried}`;
    }
    return `${helped} fois sur ${tried}`;
  }

  /** Short "x sur y" for bars. */
  ofCount(value: number, of: number): string {
    return this.session.isExpert() ? `${value}/${of}` : `${value} sur ${of}`;
  }

  percent(rate: number): string {
    return percentFr(rate);
  }

  levelLabel(level: Level): string {
    return LEVELS[level].label;
  }
  levelIcon(level: Level): string {
    return LEVELS[level].icon;
  }
  levelTone(level: Level): Tone {
    return LEVELS[level].tone;
  }

  /** "enfant" under 12, "jeune" from 12 (SPEC §7.7). */
  childNoun(age: number | null | undefined): 'enfant' | 'jeune' {
    return age !== null && age !== undefined && age >= 12 ? 'jeune' : 'enfant';
  }

  pronouns(sex: Sex | null | undefined): Pronouns {
    return sex === 'F' ? { il: 'elle', lui: 'elle', le: 'la', e: 'e' } : { il: 'il', lui: 'lui', le: 'le', e: '' };
  }
}
