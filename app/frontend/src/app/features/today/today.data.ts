import { Observable, catchError, combineLatest, map, of, startWith, timer } from 'rxjs';
import { EpisodeDto, Sex, SlotId } from '../../core/api/models';
import { lowerFirst, plural } from '../../core/fr';

/** Async state of one API call, for skeleton / content / error templates. */
export type Load<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error' };

export const LOADING = { status: 'loading' } as const;

/**
 * Wraps a request into a Load<T> stream. Skeletons stay at least `minMs` (SPEC §7.6: 300 ms)
 * so a fast answer does not flicker.
 */
export function load<T>(request: Observable<T>, minMs = 300): Observable<Load<T>> {
  return combineLatest([request, timer(minMs)]).pipe(
    map(([data]) => ({ status: 'ready', data }) as Load<T>),
    catchError(() => of({ status: 'error' } as Load<T>)),
    startWith(LOADING as Load<T>),
  );
}

export const dataOf = <T>(state: Load<T>): T | null => (state.status === 'ready' ? state.data : null);

// ----------------------------------------------------------------------------- episode wording

const TODAY_WHEN: Record<SlotId, string> = {
  S1: 'Ce matin',
  S2: 'Ce matin',
  S3: 'Ce matin',
  S4: 'Ce midi',
  S5: 'Cet après-midi',
  S6: 'Cet après-midi',
  S7: 'Ce soir',
  S8: 'Ce soir',
  S9: 'Cette nuit',
};

/**
 * The home card's two sentences (SPEC §7.7):
 * "Ce midi, un moment de tension dans la cour." / "Apaisé en 3 minutes avec Olivier."
 * `place` is the plain place label ("Dans la cour").
 */
export function episodeSentences(e: EpisodeDto, place: string | null, sex: Sex | undefined): { head: string; sub: string } {
  const when = (e.slot && TODAY_WHEN[e.slot]) || 'Aujourd’hui';
  const calmed = e.outcome.tone === 'calm';
  const what = calmed ? 'un moment de tension' : e.outcome.tone === 'danger' ? 'une crise' : 'une crise, sans blessure ni casse';
  const where = place ? ` ${lowerFirst(place)}` : '';
  const who = e.responder?.firstName ? ` avec ${e.responder.firstName}` : '';
  const agree = sex === 'F' ? 'e' : '';
  let sub: string;
  if (calmed) sub = e.minutes ? `Apaisé${agree} en ${plural(e.minutes, 'minute')}${who}.` : `Apaisé${agree}${who}.`;
  else sub = e.minutes ? `Cela a duré ${plural(e.minutes, 'minute')}.` : 'L’équipe était présente.';
  return { head: `${when}, ${what}${where}.`, sub };
}

/** "Ce soir" for a slot, "Aujourd’hui" without one. */
export function todayWhen(slot: SlotId | undefined): string {
  return (slot && TODAY_WHEN[slot]) || 'Aujourd’hui';
}

/**
 * One episode noted outside the DITEP journal (Veille, Après, family), under a title that already says
 * when and where ("Ce soir à la maison"): "Un moment de tension." / "Apaisé en 6 minutes, avec vous."
 * `me` is the signed-in persona's first name, so their own name reads "vous".
 */
export function homeSentences(e: EpisodeDto, sex: Sex | undefined, me: string | undefined): { head: string; sub: string } {
  const calmed = e.outcome.tone === 'calm';
  const head = calmed ? 'Un moment de tension.' : e.outcome.tone === 'danger' ? 'Une crise.' : 'Une crise, sans blessure ni casse.';
  const name = e.responder?.firstName;
  const who = name ? (name === me ? ', avec vous' : ` avec ${name}`) : '';
  const agree = sex === 'F' ? 'e' : '';
  let sub: string;
  if (calmed) sub = e.minutes ? `Apaisé${agree} en ${plural(e.minutes, 'minute')}${who}.` : `Apaisé${agree}${who}.`;
  else sub = e.minutes ? `Cela a duré ${plural(e.minutes, 'minute')}.` : 'Prenez soin de vous aussi.';
  return { head, sub };
}

/** Splits one evidence paragraph into short lines (one sentence each) for "Pourquoi ?". */
export function evidenceLines(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-ZÀÂÉÈÊÎÔÛÇ«])/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** "À midi et en soirée" from slot labels. */
export function joinFr(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}
