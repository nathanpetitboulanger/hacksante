import { Injectable, NgZone, inject, signal } from '@angular/core';

/** Minimal shape of the Web Speech API recogniser (not in lib.dom for every browser). */
interface Recognizer {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognizerCtor = new () => Recognizer;

/**
 * Speech to text (fr-FR), one sentence at a time: `listenOnce()` resolves with what was said, or
 * null (silence, refusal, error). `supported` is false on browsers without the API (Firefox,
 * some iPhones): callers hide their 🎤 button. Nothing leaves the browser API.
 */
@Injectable({ providedIn: 'root' })
export class VoiceInputService {
  private readonly zone = inject(NgZone);
  private readonly ctor: RecognizerCtor | null =
    typeof window === 'undefined'
      ? null
      : ((window as unknown as { SpeechRecognition?: RecognizerCtor }).SpeechRecognition ??
        (window as unknown as { webkitSpeechRecognition?: RecognizerCtor }).webkitSpeechRecognition ??
        null);

  readonly supported = this.ctor !== null;
  private readonly _listening = signal(false);
  readonly listening = this._listening.asReadonly();
  private current: Recognizer | null = null;

  listenOnce(): Promise<string | null> {
    if (!this.ctor) return Promise.resolve(null);
    this.stop();
    const rec = new this.ctor();
    rec.lang = 'fr-FR';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    this.current = rec;
    this._listening.set(true);
    return new Promise((resolve) => {
      let heard: string | null = null;
      rec.onresult = (e) => {
        heard = e.results[0]?.[0]?.transcript?.trim() || null;
      };
      rec.onerror = () => {
        heard = null;
      };
      rec.onend = () =>
        this.zone.run(() => {
          if (this.current === rec) {
            this.current = null;
            this._listening.set(false);
          }
          resolve(heard);
        });
      try {
        rec.start();
      } catch {
        this.current = null;
        this._listening.set(false);
        resolve(null);
      }
    });
  }

  stop(): void {
    const rec = this.current;
    this.current = null;
    this._listening.set(false);
    rec?.abort();
  }
}
