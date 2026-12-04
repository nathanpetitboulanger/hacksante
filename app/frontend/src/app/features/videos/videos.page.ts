import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, signal, viewChildren } from '@angular/core';
import { IconComponent } from '../../ui/icon.component';

interface Clip {
  src: string;
  vote: 'up' | 'down' | null;
}

/** Mockup: TikTok-style vertical feed of two looping clips. Like / dislike are local only (not wired). */
@Component({
  selector: 'app-videos-page',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="feed">
      @for (clip of clips(); track clip.src; let i = $index) {
        <section class="slide">
          <video #vid [src]="clip.src" loop muted playsinline autoplay preload="auto" (click)="toggle(vid)"></video>
          <div class="actions">
            <button type="button" class="act" [class.on-up]="clip.vote === 'up'" aria-label="J’aime" (click)="vote(i, 'up')">
              <ui-icon name="thumbs-up" [size]="30" />
            </button>
            <button type="button" class="act" [class.on-down]="clip.vote === 'down'" aria-label="Je n’aime pas" (click)="vote(i, 'down')">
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
      background: #000;
      scrollbar-width: none;
    }
    .feed::-webkit-scrollbar { display: none; }
    @media (min-width: 1024px) {
      .feed { height: calc(100dvh - var(--header-h) - var(--sp-12)); max-width: 480px; margin: 0 auto; border-radius: 16px; }
    }
    .slide { position: relative; height: 100%; scroll-snap-align: start; scroll-snap-stop: always; }
    video { width: 100%; height: 100%; object-fit: contain; display: block; }
    .actions { position: absolute; right: 12px; bottom: 24px; display: flex; flex-direction: column; gap: 16px; }
    .act {
      width: 56px; height: 56px; border-radius: 9999px; display: inline-flex; align-items: center; justify-content: center;
      color: #fff; background: rgba(0, 0, 0, 0.45); backdrop-filter: blur(4px); transition: transform 0.15s, background 0.15s;
    }
    .act:active { transform: scale(0.9); }
    .act.on-up { background: #e11d48; }
    .act.on-down { background: #475569; }
  `,
})
export class VideosPage implements AfterViewInit, OnDestroy {
  protected readonly clips = signal<Clip[]>([
    { src: 'assets/videos/clip-1.mp4', vote: null },
    { src: 'assets/videos/clip-2.mp4', vote: null },
  ]);
  private readonly videos = viewChildren<ElementRef<HTMLVideoElement>>('vid');
  private observer?: IntersectionObserver;

  ngAfterViewInit(): void {
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const v = e.target as HTMLVideoElement;
          if (e.isIntersecting) void v.play().catch(() => {});
          else v.pause();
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

  protected vote(i: number, dir: 'up' | 'down'): void {
    this.clips.update((cs) => cs.map((c, j) => (j === i ? { ...c, vote: c.vote === dir ? null : dir } : c)));
  }
}
