import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Audience, PersonaDto } from '../../core/api/models';
import { AvatarComponent } from '../../ui/avatar.component';
import { WELCOME_COPY } from './welcome.copy';

interface Spot {
  persona: PersonaDto;
  role: string;
  /** Position of the avatar centre, in % of the box. */
  x: number;
  y: number;
}

/** Where each audience sits around the child (box 320 × 200). */
const SPOTS: Record<Audience, { x: number; y: number }> = {
  parent: { x: 15, y: 30 },
  transport: { x: 85, y: 30 },
  referent: { x: 50, y: 86 },
};

/**
 * The welcome's hero moment: the three adults around the same child, joined by the
 * relay. The child disc (with the brand's two rings) grows in, the links draw from it,
 * then each adult pops in. One-shot, no loop; reduced motion = fades only.
 */
@Component({
  selector: 'app-welcome-hero',
  standalone: true,
  imports: [AvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', role: 'img', '[attr.aria-label]': 'label' },
  template: `
    <div class="hero-box relative mx-auto" aria-hidden="true">
      <svg class="absolute inset-0 h-full w-full" viewBox="0 0 320 200" preserveAspectRatio="none">
        @for (s of spots(); track s.persona.id; let i = $index) {
          <line
            class="link"
            [style.animation-delay.ms]="260 + i * 120"
            x1="160"
            y1="88"
            [attr.x2]="(s.x / 100) * 320"
            [attr.y2]="(s.y / 100) * 200"
            pathLength="1"
          />
        }
      </svg>

      <span class="ripple absolute" style="left: 50%; top: 44%"></span>
      <span class="child absolute inline-flex items-center justify-center rounded-full bg-primary-700 shadow-3" style="left: 50%; top: 44%">
        <svg width="44" height="44" viewBox="0 0 32 32">
          <circle cx="12.5" cy="16" r="6.5" fill="none" stroke="var(--c-on-primary)" stroke-width="2.4" />
          <circle cx="19.5" cy="16" r="6.5" fill="none" stroke="var(--c-accent)" stroke-width="2.4" />
        </svg>
      </span>

      @for (s of spots(); track s.persona.id; let i = $index) {
        <span class="adult absolute flex flex-col items-center" [style.left.%]="s.x" [style.top.%]="s.y" [style.animation-delay.ms]="520 + i * 140">
          <span class="halo inline-flex rounded-full bg-surface p-1 shadow-2">
            <ui-avatar [seed]="s.persona.avatarSeed" [name]="s.persona.firstName" [size]="52" [decorative]="true" />
          </span>
          <span class="role mt-1 whitespace-nowrap rounded-full bg-surface px-2 text-caption font-bold text-primary-700 shadow-1">{{ s.role }}</span>
        </span>
      }
    </div>
  `,
  styles: `
    .hero-box { width: min(100%, 320px); aspect-ratio: 320 / 200; }
    .link {
      stroke: var(--c-primary-300);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-dasharray: 1;
      stroke-dashoffset: 1;
      vector-effect: non-scaling-stroke;
      animation: draw var(--d-hero) var(--e-standard) forwards;
    }
    .child {
      width: 72px;
      height: 72px;
      transform: translate(-50%, -50%) scale(0.4);
      opacity: 0;
      animation: grow var(--d-slow) var(--e-spring) 80ms forwards;
    }
    .ripple {
      width: 72px;
      height: 72px;
      border-radius: var(--r-full);
      border: 2px solid var(--c-primary-300);
      transform: translate(-50%, -50%);
      opacity: 0;
      animation: ripple 1400ms var(--e-standard) 900ms 1 both;
    }
    .adult {
      transform: translate(-50%, -32px);
      opacity: 0;
      animation: pop var(--d-slow) var(--e-spring) forwards;
    }
    @keyframes draw { to { stroke-dashoffset: 0; } }
    @keyframes grow { to { opacity: 1; transform: translate(-50%, -50%) scale(1); } }
    @keyframes pop {
      from { opacity: 0; transform: translate(-50%, -32px) scale(0.6); }
      to { opacity: 1; transform: translate(-50%, -32px) scale(1); }
    }
    @keyframes ripple {
      0% { opacity: 0.8; transform: translate(-50%, -50%) scale(1); }
      100% { opacity: 0; transform: translate(-50%, -50%) scale(2.4); }
    }
    :host-context([data-motion='reduced']) .link { animation: none; stroke-dashoffset: 0; }
    :host-context([data-motion='reduced']) .ripple { display: none; }
    :host-context([data-motion='reduced']) .child,
    :host-context([data-motion='reduced']) .adult { animation-name: relais-fade-in; animation-timing-function: linear; opacity: 1; }
    :host-context([data-motion='reduced']) .child { transform: translate(-50%, -50%); }
    @media (prefers-reduced-motion: reduce) {
      .link { animation: none; stroke-dashoffset: 0; }
      .ripple { display: none; }
      .child { transform: translate(-50%, -50%); opacity: 1; animation: none; }
      .adult { opacity: 1; animation: none; }
    }
  `,
})
export class WelcomeHeroComponent {
  readonly personas = input<PersonaDto[]>([]);
  protected readonly label = WELCOME_COPY.heroLabel;

  protected readonly spots = computed<Spot[]>(() =>
    this.personas()
      .filter((p) => SPOTS[p.audience])
      .map((p) => ({ persona: p, role: WELCOME_COPY.heroRoles[p.audience], ...SPOTS[p.audience] })),
  );
}
