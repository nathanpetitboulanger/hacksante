import { Level, Tone } from '../core/api/models';

/** Tailwind classes per tone. Literal strings so the Tailwind JIT sees them. */
export const TONE_SOFT: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-ink',
  calm: 'bg-calm-soft text-calm-ink',
  watch: 'bg-watch-soft text-watch-ink',
  tension: 'bg-tension-soft text-tension-ink',
  danger: 'bg-danger-soft text-danger-ink',
  accent: 'bg-accent-soft text-accent-ink',
};

export const TONE_BORDER: Record<Tone, string> = {
  neutral: 'border-border',
  calm: 'border-transparent',
  watch: 'border-transparent',
  tension: 'border-transparent',
  danger: 'border-transparent',
  accent: 'border-transparent',
};

export const TONE_SOLID: Record<Tone, string> = {
  neutral: 'bg-ink-2 text-on-solid',
  calm: 'bg-calm text-on-solid',
  watch: 'bg-watch text-primary-900',
  tension: 'bg-tension text-on-solid',
  danger: 'bg-danger text-on-solid',
  accent: 'bg-accent text-primary-900',
};

export const TONE_TEXT: Record<Tone, string> = {
  neutral: 'text-ink-2',
  calm: 'text-calm-ink',
  watch: 'text-watch-ink',
  tension: 'text-tension-ink',
  danger: 'text-danger-ink',
  accent: 'text-accent-ink',
};

/** Default icon for a tone (colour is never the only signal). */
export const TONE_ICON: Record<Tone, string> = {
  neutral: 'info',
  calm: 'smile',
  watch: 'eye',
  tension: 'triangle-alert',
  danger: 'siren',
  accent: 'sparkles',
};

export const levelTone = (level: Level | 'neutral'): Tone => (level === 'neutral' ? 'neutral' : level);
