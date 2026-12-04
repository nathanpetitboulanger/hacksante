import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Token sets (background, blob, ink) for avatars, on our palette. Six clearly different looks
 * (light teal, deep teal, green, apricot, sunflower, terracotta) so people seen side by side
 * rarely share one.
 */
const PALETTE: { bg: string; blob: string; ink: string }[] = [
  { bg: 'var(--c-calm-soft)', blob: 'var(--c-calm)', ink: 'var(--c-calm-ink)' },
  { bg: 'var(--c-primary-700)', blob: 'var(--c-primary-500)', ink: 'var(--c-on-primary)' },
  { bg: 'var(--c-accent-soft)', blob: 'var(--c-accent)', ink: 'var(--c-accent-ink)' },
  { bg: 'var(--c-watch-soft)', blob: 'var(--c-watch)', ink: 'var(--c-watch-ink)' },
  { bg: 'var(--c-primary-100)', blob: 'var(--c-primary-300)', ink: 'var(--c-primary-700)' },
  { bg: 'var(--c-tension-soft)', blob: 'var(--c-tension)', ink: 'var(--c-tension-ink)' },
];

/** Three soft blob shapes, picked by the same hash. */
const BLOBS = [
  'M50 8c19 0 38 12 40 32s-9 40-29 46S16 84 10 64 13 18 30 11c6-2 13-3 20-3z',
  'M54 6c18 3 36 18 37 38S78 88 56 92 12 84 8 62 18 14 38 8c5-2 11-2 16-2z',
  'M46 7c20-2 42 9 45 30s-6 45-28 51S14 86 9 64 10 22 26 13c6-3 13-5 20-6z',
];

/**
 * Fixed salt of the hash: chosen so the demo cast gets distinct colours (Axel apricot,
 * Nadia light teal, Karim green, Valérie deep teal; Karim's four children all differ).
 */
const SALT = 175;

/** FNV-1a then a murmur3 finaliser: short seeds ("nadia", "J067") spread over the palette. */
function seedHash(seed: string): number {
  let h = (0x811c9dc5 ^ SALT) >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Deterministic avatar colours and blob for a seed (SPEC §7.3). */
export function avatarColors(seed: string): { bg: string; blob: string; ink: string; shape: string } {
  const hash = seedHash(seed);
  const p = PALETTE[hash % PALETTE.length];
  return { ...p, shape: BLOBS[(hash >>> 8) % BLOBS.length] };
}

/**
 * Seed-based avatar: soft blob + initial, no photos. Sizes 32 / 48 / 72.
 *   <ui-avatar seed="J067" name="Axel" [size]="48" />
 */
@Component({
  selector: 'ui-avatar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex shrink-0 select-none',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[attr.role]': 'decorative() ? null : "img"',
    '[attr.aria-label]': 'decorative() ? null : name()',
    '[attr.aria-hidden]': 'decorative() ? "true" : null',
  },
  template: `
    <svg viewBox="0 0 100 100" class="h-full w-full overflow-visible" aria-hidden="true">
      <circle cx="50" cy="50" r="50" [attr.fill]="colors().bg" />
      <path [attr.d]="colors().shape" [attr.fill]="colors().blob" opacity="0.55" />
      <text
        x="50"
        y="51"
        text-anchor="middle"
        dominant-baseline="central"
        [attr.fill]="colors().ink"
        font-weight="800"
        [attr.font-size]="initial().length > 1 ? 36 : 44"
        style="font-family: var(--font-sans)"
      >
        {{ initial() }}
      </text>
    </svg>
  `,
})
export class AvatarComponent {
  readonly seed = input<string>('');
  readonly name = input<string>('');
  readonly size = input<32 | 48 | 72 | number>(48);
  /** True when the name is written next to it (avoids double reading). */
  readonly decorative = input(false);

  protected readonly colors = computed(() => avatarColors(this.seed() || this.name()));
  protected readonly initial = computed(() => (this.name().trim()[0] ?? '?').toUpperCase());
}
