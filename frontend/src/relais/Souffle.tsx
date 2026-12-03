import { useEffect, useState } from 'react';
import { canVibrate, vibrate } from './voice';

// 4 s in / 6 s out. Haptics: pulse group during the inhale, silence during the exhale,
// so it can be followed with the phone in a pocket. iOS (no Vibration API): soft audio tone.
const IN = 4000;
const OUT = 6000;
const PULSES = [400, 600, 400, 600, 400, 600, 400];

function audioBreath(ctx: AudioContext) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = 196;
  gain.gain.value = 0;
  osc.connect(gain).connect(ctx.destination);
  const t = ctx.currentTime;
  gain.gain.linearRampToValueAtTime(0.08, t + IN / 1000);
  gain.gain.linearRampToValueAtTime(0, t + (IN + OUT) / 1000);
  osc.frequency.linearRampToValueAtTime(262, t + IN / 1000);
  osc.frequency.linearRampToValueAtTime(196, t + (IN + OUT) / 1000);
  osc.start(t);
  osc.stop(t + (IN + OUT) / 1000 + 0.1);
}

export function Souffle({ onClose }: { onClose: () => void }) {
  const [phase, setPhase] = useState<'in' | 'out'>('in');
  const [cycles, setCycles] = useState(0);

  useEffect(() => {
    let ctx: AudioContext | null = null;
    if (!canVibrate()) {
      try {
        ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    const cycle = () => {
      setPhase('in');
      if (canVibrate()) vibrate(PULSES);
      else if (ctx) audioBreath(ctx);
      outTimer = setTimeout(() => setPhase('out'), IN);
      setCycles((c) => c + 1);
    };
    let outTimer: ReturnType<typeof setTimeout> | undefined;
    cycle();
    const iv = setInterval(cycle, IN + OUT);
    return () => {
      clearInterval(iv);
      clearTimeout(outTimer);
      vibrate(0);
      void ctx?.close();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 text-white" role="dialog" aria-label="Souffle">
      <p className="mb-2 text-slate-400">Pour vous, l'adulte</p>
      <div className="relative mb-10 flex h-72 w-72 items-center justify-center">
        <div className="souffle-circle absolute inset-0 rounded-full bg-sky-500/30 ring-4 ring-sky-300/60" />
        <span className="relative text-4xl font-bold" aria-live="polite">
          {phase === 'in' ? 'Inspirez…' : 'Expirez…'}
        </span>
      </div>
      <p className="mb-2 text-xl">Vous faites bien.</p>
      <p className="mb-8 text-slate-400">
        {canVibrate() ? 'Le téléphone vibre quand vous inspirez. Gardez-le en poche.' : 'Suivez le cercle et le son.'}
        {cycles > 2 ? ` · ${cycles} respirations` : ''}
      </p>
      <button className="btn min-h-[64px] w-64 border border-slate-600 text-xl text-white" onClick={onClose}>
        Retour
      </button>
    </div>
  );
}
