import { IsoDate } from '../../core/api/models';
import { parseLocal } from '../../core/clock.service';

const longFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** "2025-06-03" → "3 juin 2025" (no weekday: used for file and document dates). */
export function longDate(iso: IsoDate): string {
  return longFmt.format(parseLocal(iso.slice(0, 10)));
}

/** Whole months between two ISO dates (b − a), rounded down. */
export function monthsBetween(a: IsoDate, b: IsoDate): number {
  const da = parseLocal(a.slice(0, 10));
  const db = parseLocal(b.slice(0, 10));
  let months = (db.getFullYear() - da.getFullYear()) * 12 + (db.getMonth() - da.getMonth());
  if (db.getDate() < da.getDate()) months--;
  return Math.max(0, months);
}

/** "YYYY-MM" shifted by n months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Lower-cases the first letter (labels used mid-sentence). */
export const lowerFirst = (text: string): string => (text ? text.charAt(0).toLowerCase() + text.slice(1) : text);
