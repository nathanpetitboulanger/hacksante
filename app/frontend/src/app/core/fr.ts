/**
 * French typography helpers. Use them for every user-facing string built in code:
 * narrow no-break space before ? ! : ; and inside « », "12 h 13", "88 %".
 */
export const NNBSP = ' '; // espace fine insécable
export const NBSP = ' '; // espace insécable

/** « text » with narrow no-break spaces. */
export const quote = (text: string): string => `«${NNBSP}${text.trim()}${NNBSP}»`;

/** Replaces plain spaces before ? ! : ; with a narrow no-break space. */
export const frPunct = (text: string): string => text.replace(/ ([?!:;])/g, `${NNBSP}$1`);

/** "12:13" or (12, 13) → "12 h 13"; "12:00" → "12 h". */
export function timeFr(hhmm: string): string;
export function timeFr(hours: number, minutes: number): string;
export function timeFr(a: string | number, b?: number): string {
  const [h, m] = typeof a === 'string' ? a.split(':').map(Number) : [a, b ?? 0];
  return m ? `${h}${NBSP}h${NBSP}${String(m).padStart(2, '0')}` : `${h}${NBSP}h`;
}

/** 0.88 → "88 %". */
export const percentFr = (rate: number): string => `${Math.round(rate * 100)}${NNBSP}%`;

/** Capitalises the first letter. */
export const capitalize = (text: string): string => (text ? text[0].toUpperCase() + text.slice(1) : text);

/** French plural helper: plural(3, 'épisode') → "3 épisodes". */
export const plural = (n: number, singular: string, pluralForm = `${singular}s`): string =>
  `${n}${NBSP}${n > 1 ? pluralForm : singular}`;

/** True when a word starts with a vowel or a mute h (French elision: "d’Axel", "qu’Inès"). */
export const startsWithVowel = (word: string): boolean => /^[aeiouyhâàäéèêëîïôöûüœ]/i.test(word.trim());

/** "de" + name with elision: de('Axel') → "d’Axel", de('Marius') → "de Marius". */
export const de = (word: string): string => (startsWithVowel(word) ? `d’${word.trim()}` : `de ${word.trim()}`);

/** "que" + word with elision: que('il') → "qu’il". */
export const que = (word: string): string => (startsWithVowel(word) ? `qu’${word.trim()}` : `que ${word.trim()}`);

/** Lower-cases the first letter ("Dans la cour" → "dans la cour"). */
export const lowerFirst = (text: string): string => (text ? text[0].toLowerCase() + text.slice(1) : text);

/** Normalises API text for display: typographic apostrophes, narrow spaces before ? ! : ; and inside « ». */
export const typo = (text: string | null | undefined): string =>
  frPunct((text ?? '').replace(/'/g, '’'))
    .replace(/« /g, `«${NNBSP}`)
    .replace(/ »/g, `${NNBSP}»`);
