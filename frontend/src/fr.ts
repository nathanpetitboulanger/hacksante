// French UI strings and label helpers (single place, per docs/02-technical.md §10).
import type { AgeBand, Audience, CardItem, Child, Setting, Vigilance } from './api/types';

export const AGE_BANDS: AgeBand[] = ['4-6', '7-10', '11-14', '15-18'];
export const ageBandLabel = (b: string) => `${b.replace('-', '–')} ans`;

export const SETTINGS: { key: Setting; label: string; icon: string }[] = [
  { key: 'transport', label: 'Transport', icon: '🚐' },
  { key: 'home', label: 'Domicile', icon: '🏠' },
  { key: 'institution', label: 'Structure / école / soin', icon: '🏢' },
  { key: 'camp', label: 'Séjour', icon: '⛺' },
  { key: 'outdoor', label: 'Extérieur', icon: '🌳' },
];
export const settingLabel = (s?: string) => SETTINGS.find((x) => x.key === s)?.label ?? s ?? '';

export const ROLE_HINTS: { key: string; label: string }[] = [
  { key: 'pro', label: 'Professionnel·le' },
  { key: 'parent', label: 'Parent' },
  { key: 'transport', label: 'Transport' },
  { key: 'remplacant', label: 'Remplaçant·e' },
  { key: 'animateur', label: 'Animateur·rice' },
  { key: 'autre', label: 'Autre' },
];

export const VIGILANCE: Record<Vigilance, { emoji: string; label: string; cls: string }> = {
  green: { emoji: '🟢', label: 'Journée normale', cls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100' },
  orange: { emoji: '🟠', label: 'Journée sensible', cls: 'bg-orange-100 text-orange-900 dark:bg-orange-900/40 dark:text-orange-100' },
  red: { emoji: '🔴', label: 'Très sensible, prévenir le référent', cls: 'bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-100' },
};

export const CONTEXT_TAGS: { key: string; label: string }[] = [
  { key: 'nuit_difficile', label: 'Nuit difficile' },
  { key: 'douleur_malade', label: 'Douleur / malade' },
  { key: 'changement_routine', label: 'Changement de routine' },
  { key: 'evenement_familial', label: 'Événement familial' },
  { key: 'traitement_modifie', label: 'Traitement modifié' },
  { key: 'deja_crise', label: "A déjà été en crise aujourd'hui" },
];
export const contextTagLabel = (k: string) => CONTEXT_TAGS.find((t) => t.key === k)?.label ?? k.replace(/_/g, ' ');

export const AUDIENCES: { key: Audience; label: string; hint: string }[] = [
  { key: 'transport', label: 'Transport', hint: 'Signaux, ce qui apaise, à éviter, bulle, qui appeler' },
  { key: 'replacement', label: 'Remplaçant·e', hint: '+ communication, déclencheurs' },
  { key: 'camp', label: 'Séjour / animation', hint: 'Comme transport + routines' },
  { key: 'family', label: 'Famille', hint: 'Carte complète sauf notes d’équipe' },
];

export const DURATIONS = [
  { key: 'today', label: "Aujourd'hui" },
  { key: '48h', label: '48 h' },
  { key: '7d', label: '7 jours' },
  { key: 'revocation', label: 'Jusqu’à révocation (30 j max)' },
];

export const COMM_MODES: Record<string, string> = {
  verbal: 'Parle',
  few_words: 'Peu de mots',
  non_verbal: 'Non verbal',
  pictos: 'Pictogrammes',
};

export const GENERIC_TRIGGERS = [
  'Attente sans explication',
  'Bruit fort',
  'Changement imprévu',
  'Frustration / refus',
  'Conflit avec un autre enfant',
  'Fatigue',
  'Faim',
];

export function itemText(x: CardItem): string {
  if (typeof x === 'string') return x;
  return x.text ?? x.label ?? x.key ?? '';
}
export function itemKey(x: CardItem): string {
  if (typeof x === 'string') return x;
  return x.key ?? x.text ?? x.label ?? '';
}

export function childAge(c: Child): number | null {
  if (typeof c.age === 'number') return c.age;
  if (c.birth_date) {
    const b = new Date(c.birth_date);
    if (!isNaN(+b)) return Math.floor((Date.now() - +b) / (365.25 * 86400e3));
  }
  return null;
}

export function ageToBand(age: number | null | undefined): AgeBand | null {
  if (age == null) return null;
  if (age <= 6) return '4-6';
  if (age <= 10) return '7-10';
  if (age <= 14) return '11-14';
  return '15-18';
}

/** Engine bands: '4-6' | '7-10' | '11-14' | '15-18' (backend may send '15-17' / '18+'). */
export const childBand = (c: Child): AgeBand | null => {
  const b = ageToBand(childAge(c));
  if (b) return b;
  const raw = c.age_band as string | undefined;
  if (raw === '15-17' || raw === '18+') return '15-18';
  return (raw as AgeBand) ?? null;
};
export const childName = (c: { first_name: string; last_initial?: string }) =>
  c.last_initial ? `${c.first_name} ${c.last_initial.replace(/\.$/, '')}.` : c.first_name;

export const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) : '';
export const fmtDateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
export const fmtTime = (iso?: string | number | null) =>
  iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
