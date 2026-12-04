import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';

/** Longest piece handed to the engine at once (Chrome stops long utterances after ~15 s). */
const MAX_CHUNK = 220;

/**
 * Read-aloud (« Écouter », SPEC §8.2 P2-3) with the Web Speech API, in French, on the device.
 * One thing speaks at a time: `speak(text, id)` replaces whatever was playing, `speakingId()`
 * tells each button whether it is the one playing. Stops on navigation and when the page is
 * hidden. Unsupported browsers: `supported` is false and the buttons hide themselves.
 */
@Injectable({ providedIn: 'root' })
export class SpeechService {
  private readonly synth: SpeechSynthesis | null =
    typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
      ? window.speechSynthesis
      : null;

  readonly supported = this.synth !== null;
  private readonly current = signal<string | null>(null);
  /** Id of the source being read, or null. */
  readonly speakingId = this.current.asReadonly();
  readonly speaking = computed(() => this.current() !== null);

  private generation = 0;
  private voice: SpeechSynthesisVoice | null = null;

  constructor() {
    if (!this.synth) return;
    this.pickVoice();
    // Chrome loads its voice list asynchronously.
    this.synth.addEventListener?.('voiceschanged', () => this.pickVoice());
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationStart),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(() => this.stop());
    window.addEventListener('pagehide', () => this.stop());
  }

  /** Reads `text` (or its parts, in order). `id` names the source, so its button shows « Arrêter ». */
  speak(text: string | readonly string[], id = 'default'): void {
    const synth = this.synth;
    if (!synth) return;
    const chunks = toChunks(speechText(text));
    if (!chunks.length) return;

    const gen = ++this.generation;
    const busy = synth.speaking || synth.pending;
    synth.cancel();
    this.pending = 0;
    this.current.set(id);
    // Chrome may drop an utterance queued in the same tick as cancel(): give it a moment.
    this.ready = busy ? new Promise((r) => setTimeout(r, 80)) : Promise.resolve();
    void this.ready.then(() => this.queue(chunks, gen));
  }

  /**
   * Adds `text` after what `id` is saying (a reply read sentence by sentence as it is written),
   * without cutting it; if `id` is not speaking, same as `speak`.
   */
  say(text: string | readonly string[], id = 'default'): void {
    if (!this.synth || this.current() !== id) {
      this.speak(text, id);
      return;
    }
    const chunks = toChunks(speechText(text));
    if (!chunks.length) return;
    const gen = this.generation;
    void this.ready.then(() => this.queue(chunks, gen));
  }

  private pending = 0;
  private ready: Promise<void> = Promise.resolve();

  private queue(chunks: readonly string[], gen: number): void {
    const synth = this.synth;
    if (!synth || gen !== this.generation) return;
    for (const chunk of chunks) {
      const u = new SpeechSynthesisUtterance(chunk);
      u.lang = this.voice?.lang ?? 'fr-FR';
      if (this.voice) u.voice = this.voice;
      u.rate = 0.95;
      u.pitch = 1;
      this.pending++;
      u.addEventListener('end', () => this.finished(gen));
      u.addEventListener('error', (e: SpeechSynthesisErrorEvent) => {
        if (gen !== this.generation) return;
        if (e.error === 'interrupted' || e.error === 'canceled') return;
        this.finished(gen);
      });
      synth.speak(u);
    }
  }

  private finished(gen: number): void {
    if (gen !== this.generation) return;
    this.pending = Math.max(0, this.pending - 1);
    if (this.pending === 0) this.current.set(null);
  }

  /** Same button, second tap: stop. */
  toggle(text: string | readonly string[], id = 'default'): void {
    if (this.current() === id) this.stop();
    else this.speak(text, id);
  }

  stop(): void {
    if (!this.synth) return;
    this.generation++;
    if (this.current() !== null) this.current.set(null);
    if (this.synth.speaking || this.synth.pending) this.synth.cancel();
  }

  /** A French voice: fr-FR first, preferring the natural-sounding ones. */
  private pickVoice(): void {
    const voices = this.synth?.getVoices() ?? [];
    const fr = voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('fr'));
    const frFr = fr.filter((v) => v.lang.replace('_', '-').toLowerCase() === 'fr-fr');
    const pool = frFr.length ? frFr : fr;
    this.voice =
      pool.find((v) => /natural|neural|premium|enhanced|google|amélie|amelie|audrey|thomas|marie|denise|henri/i.test(v.name)) ??
      pool[0] ??
      null;
  }
}

// ------------------------------------------------------------------ text for the ear

const NBSPS = /[   ]/g;

/**
 * Turns display text into text that sounds right: no « » or quotes, no "·" (inclusive
 * endings keep the first form, separators become pauses), "12 h 13" → "12 heures 13",
 * "88 %" → "88 pour cent", Excel codes (STR_…, DEC_…) removed. Parts are joined as sentences.
 */
export function speechText(text: string | readonly string[]): string {
  const parts = (typeof text === 'string' ? [text] : [...text]).map(speechPart).filter(Boolean);
  return parts
    .map((p) => (/[.!?…:;]$/.test(p) ? p : `${p}.`))
    .join(' ')
    .trim();
}

function speechPart(raw: string | null | undefined): string {
  let t = (raw ?? '').replace(NBSPS, ' ');
  t = t
    .replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g, '') // Excel codes
    .replace(/(\p{L})·(?:e|s|es|ne|nes|le|les|rice|rices|euse|euses)\b/gu, '$1') // formé·e → formé
    .replace(/\s*[·•|]\s*/g, ', ')
    .replace(/[«»“”"„]/g, '')
    .replace(/\b(\d{1,2})\s?(?:h|:)\s?(\d{2})\b/g, (_, h: string, m: string) => `${hours(h)} ${Number(m)}`)
    .replace(/\b(\d{1,2})\s?h\b/g, (_, h: string) => hours(h))
    .replace(/(\d)\s?%/g, '$1 pour cent')
    .replace(/\s*(?:→|->|⇒)\s*/g, ', ')
    .replace(/\s+\/\s+/g, ', ')
    .replace(/\s&\s/g, ' et ')
    .replace(/^\s*(?:…|\.{3})\s*/, '') // a line that starts with a pause
    .replace(/\s*(?:…|\.{3})\s*$/, '.')
    .replace(/\s*(?:…|\.{3})\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?)])/g, '$1')
    .replace(/,\s*([.,;:!?])/g, '$1')
    .replace(/([:;.!?])\s*,/g, '$1')
    .replace(/^[\s,;:.]+|[\s,;]+$/g, '')
    .trim();
  return t;
}

const hours = (h: string): string => `${Number(h)} ${Number(h) > 1 ? 'heures' : 'heure'}`;

/** Splits on sentence ends, then packs sentences into chunks of at most MAX_CHUNK characters. */
function toChunks(text: string): string[] {
  if (!text) return [];
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [text];
  const chunks: string[] = [];
  let current = '';
  for (const s of sentences.map((x) => x.trim()).filter(Boolean)) {
    if (current && current.length + s.length + 1 > MAX_CHUNK) {
      chunks.push(current);
      current = s;
    } else {
      current = current ? `${current} ${s}` : s;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}
