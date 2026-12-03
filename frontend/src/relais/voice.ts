// Web Speech API (fr-FR) + Vibration + Wake Lock helpers. All feature-detected.

let frVoice: SpeechSynthesisVoice | null = null;

function pickVoice() {
  if (typeof speechSynthesis === 'undefined') return;
  const voices = speechSynthesis.getVoices();
  frVoice = voices.find((v) => v.lang === 'fr-FR') ?? voices.find((v) => v.lang.startsWith('fr')) ?? null;
}

if (typeof speechSynthesis !== 'undefined') {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

export const canSpeak = () => typeof speechSynthesis !== 'undefined';

export function speak(text: string) {
  if (!canSpeak() || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[«»]/g, ''));
  u.lang = 'fr-FR';
  if (frVoice) u.voice = frVoice;
  u.rate = 0.92;
  u.pitch = 0.95;
  speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (canSpeak()) speechSynthesis.cancel();
}

export const canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export function vibrate(p: number | number[]) {
  if (canVibrate()) navigator.vibrate(p);
}

/** Keeps the screen on while Mode Relais is open. Returns a release fn. */
export async function keepAwake(): Promise<() => void> {
  try {
    const wl = await (navigator as any).wakeLock?.request('screen');
    return () => void wl?.release?.().catch?.(() => undefined);
  } catch {
    return () => {};
  }
}
