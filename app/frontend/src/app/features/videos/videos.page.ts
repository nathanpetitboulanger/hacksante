import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, signal, viewChildren } from '@angular/core';
import { prefersReducedMotion } from '../../core/motion';
import { IconComponent } from '../../ui/icon.component';

interface Clip {
  src: string;
  vote: 'up' | 'down' | null;
  playing: boolean;
}

/**
 * Mockup: TikTok-style vertical feed of two looping clips. Like / dislike are local only (not wired).
 * The visible clip plays on its own, unless reduced motion is on (system or in-app toggle):
 * then nothing starts by itself and the play button starts it.
 */
@Component({
  selector: 'app-videos-page',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="sr-only">Vidéos</h1>
    <div class="feed">
      @for (clip of clips(); track clip.src; let i = $index) {
        <section class="slide" [attr.aria-label]="'Vidéo ' + (i + 1) + ' sur ' + clips().length">
          <video
            #vid
            [src]="clip.src"
            loop
            muted
            playsinline
            [attr.preload]="i === 0 ? 'auto' : 'metadata'"
            (click)="toggle(vid)"
            (play)="setPlaying(i, true)"
            (pause)="setPlaying(i, false)"
          ></video>
          <div class="actions">
            <button
              type="button"
              class="act"
              [attr.aria-label]="clip.playing ? 'Mettre en pause' : 'Lire la vidéo'"
              (click)="playPause(vid)"
            >
              <ui-icon [name]="clip.playing ? 'pause' : 'play'" [size]="30" />
            </button>
            <button type="button" class="act" [class.on-up]="clip.vote === 'up'" [attr.aria-pressed]="clip.vote === 'up'" aria-label="J’aime" (click)="vote(i, 'up')">
              <ui-icon name="thumbs-up" [size]="30" />
            </button>
            <button type="button" class="act" [class.on-down]="clip.vote === 'down'" [attr.aria-pressed]="clip.vote === 'down'" aria-label="Je n’aime pas" (click)="vote(i, 'down')">
              <ui-icon name="thumbs-down" [size]="30" />
            </button>
          </div>
        </section>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .feed {
      height: calc(100dvh - var(--header-h) - var(--nav-h) - var(--banner-h, 0px) - env(safe-area-inset-bottom));
      margin-bottom: calc(-1 * var(--sp-8));
      overflow-y: scroll;
      scroll-snap-type: y mandatory;
      background: var(--c-primary-900);
      scrollbar-width: none;
    }
    .feed::-webkit-scrollbar { display: none; }
    @media (min-width: 1024px) {
      .feed { height: calc(100dvh - var(--header-h) - var(--sp-12)); max-width: 480px; margin: 0 auto; border-radius: var(--r-md); }
    }
    .slide { position: relative; height: 100%; scroll-snap-align: start; scroll-snap-stop: always; }
    video { width: 100%; height: 100%; object-fit: contain; display: block; }
    .actions { position: absolute; right: var(--sp-3); bottom: var(--sp-6); display: flex; flex-direction: column; gap: var(--sp-4); }
    .act {
      width: 56px; height: 56px; border-radius: 9999px; display: inline-flex; align-items: center; justify-content: center;
      color: var(--c-primary-50); background: color-mix(in srgb, var(--c-primary-900) 55%, transparent); backdrop-filter: blur(4px);
      transition: transform var(--d-fast) var(--e-standard), background-color var(--d-fast) var(--e-standard);
    }
    .act:active { transform: scale(0.9); }
    .act:focus-visible { outline: 2px solid var(--c-primary-50); outline-offset: 2px; }
    .act.on-up { background: var(--c-tension); }
    .act.on-down { background: var(--c-primary-900); }
  `,
})
export class VideosPage implements AfterViewInit, OnDestroy {
  protected readonly clips = signal<Clip[]>([
    { src: 'assets/videos/clip-1.mp4', vote: null, playing: false },
    { src: 'assets/videos/clip-2.mp4', vote: null, playing: false },
  ]);
  private readonly videos = viewChildren<ElementRef<HTMLVideoElement>>('vid');
  private observer?: IntersectionObserver;

  ngAfterViewInit(): void {
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const v = e.target as HTMLVideoElement;
          if (!e.isIntersecting) v.pause();
          else if (!prefersReducedMotion()) void v.play().catch(() => {});
        }
      },
      { threshold: 0.6 },
    );
    for (const v of this.videos()) this.observer.observe(v.nativeElement);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  protected toggle(v: HTMLVideoElement): void {
    if (v.muted) { v.muted = false; return; }
    if (v.paused) void v.play(); else v.pause();
  }

  protected playPause(v: HTMLVideoElement): void {
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  }

  protected setPlaying(i: number, playing: boolean): void {
    this.clips.update((cs) => cs.map((c, j) => (j === i ? { ...c, playing } : c)));
  }

  protected vote(i: number, dir: 'up' | 'down'): void {
    this.clips.update((cs) => cs.map((c, j) => (j === i ? { ...c, vote: c.vote === dir ? null : dir } : c)));
  }
}
