import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useCard, useChild, useChildContext, useLibrary, useMe, useOncallNow, useTips } from '../api/hooks';
import type { Card } from '../api/types';
import { useSpace } from '../components/SpaceContext';
import { AGE_BANDS, SETTINGS, ageBandLabel, childBand } from '../fr';
import { endMoment, logEvent, newClientId, startMoment, type LocalMoment, type MomentEventType } from '../offline/moments';
import { Bulle } from './Bulle';
import { DEFAULT_LIBRARY } from './defaultLibrary';
import { decide, tipsToCards, type GuidanceItem } from './engine';
import { Souffle } from './Souffle';
import { keepAwake, speak, stopSpeaking, vibrate } from './voice';

type Level = 'yellow' | 'orange' | 'red';
type Lien = 'yes' | 'no';
type Step = 'who' | 'lien' | 'level' | 'guide';

const LEVELS: { key: Level; emoji: string; label: string; cls: string }[] = [
  { key: 'yellow', emoji: '🟡', label: 'Premiers signes', cls: 'bg-yellow-400 text-yellow-950' },
  { key: 'orange', emoji: '🟠', label: 'Ça monte', cls: 'bg-orange-500 text-orange-950' },
  { key: 'red', emoji: '🔴', label: 'Danger', cls: 'bg-red-600 text-white' },
];

function defaultSetting(roleHint?: string): string {
  if (!roleHint) return 'institution';
  if (/transport/i.test(roleHint)) return 'transport';
  if (/parent/i.test(roleHint)) return 'home';
  if (/anim/i.test(roleHint)) return 'camp';
  return 'institution';
}

function statsFromCard(card?: Card | null): Record<string, { tried: number; helped: number }> {
  const out: Record<string, { tried: number; helped: number }> = {};
  for (const s of card?.stats ?? []) out[s.strategy_key] = { tried: s.tried, helped: s.helped };
  (card?.content.soothers ?? []).forEach((s, i) => {
    if (typeof s === 'string') return;
    const tried = s.stats?.tried ?? s.tried;
    if (typeof tried === 'number') out[s.key ?? `s${i}`] ??= { tried, helped: s.stats?.helped ?? s.helped ?? 0 };
  });
  return out;
}

const getVoicePref = () => {
  try {
    return localStorage.getItem('relais.voice');
  } catch {
    return null;
  }
};

/** Big button used everywhere in Mode Relais (≥ 64 px). */
function Big({ children, className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...p} className={`flex min-h-[72px] w-full items-center justify-center gap-3 rounded-2xl px-4 text-2xl font-bold active:scale-[0.98] ${className}`}>
      {children}
    </button>
  );
}

export function ModeRelais() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const me = useMe();
  const { spaceId } = useSpace();
  const childId = params.get('child') ?? undefined;
  const child = useChild(childId);
  const card = useCard(childId);
  const ctx = useChildContext(childId);
  const lib = useLibrary();
  const tips = useTips();
  const oncall = useOncallNow(spaceId);

  const [setting, setSetting] = useState<string>(params.get('setting') ?? '');
  const [ageBand, setAgeBand] = useState<string | null>(null);
  const [step, setStep] = useState<Step>(childId ? 'lien' : 'who');
  const [lien, setLien] = useState<Lien | null>(null);
  const [level, setLevel] = useState<Level | null>(null);
  const [shown, setShown] = useState<string[]>([]);
  const [noEffect, setNoEffect] = useState<string[]>([]);
  const [why, setWhy] = useState(false);
  const [overlay, setOverlay] = useState<'souffle' | 'bulle' | null>(null);
  const [voice, setVoice] = useState<boolean | null>(null);
  const momentRef = useRef<Promise<LocalMoment> | null>(null);

  const eff = setting || defaultSetting(me.data?.role_hint);
  const band = ageBand ?? (child.data ? childBand(child.data) : null) ?? '7-10';
  const voiceOn = voice ?? (getVoicePref() != null ? getVoicePref() === '1' : eff === 'transport');
  const name = child.data?.first_name;

  // Screen stays on while in Mode Relais.
  useEffect(() => {
    let release = () => {};
    void keepAwake().then((r) => (release = r));
    return () => {
      release();
      stopSpeaking();
    };
  }, []);

  const ensureMoment = () => {
    if (!momentRef.current)
      momentRef.current = startMoment({
        client_id: newClientId(),
        space_id: child.data?.space_id ?? spaceId,
        child_id: childId ?? null,
        child_name: name ?? null,
        age_band: band,
        setting: eff,
      });
    return momentRef.current;
  };

  const log = (type: MomentEventType, payload?: Record<string, unknown>, label?: { key: string; text: string }) => {
    void ensureMoment().then((m) => {
      if (label) m.labels[label.key] = label.text;
      return logEvent(m, type, payload);
    });
  };

  const engineCard = useMemo(() => {
    if (!card.data) return null;
    return { ...card.data.content, first_name: name ?? null } as any;
  }, [card.data, name]);

  const library = useMemo(() => {
    const base = lib.data && lib.data.length ? lib.data : DEFAULT_LIBRARY;
    return [...(base as any[]), ...tipsToCards((tips.data ?? []) as any[])];
  }, [lib.data, tips.data]);

  const out = useMemo(() => {
    if (!level || !lien) return null;
    return decide(
      {
        age_band: band,
        level,
        lien,
        setting: eff,
        vehicle_moving: eff === 'transport',
        child_id: childId ?? null,
        already_shown: shown,
        no_effect: noEffect,
      },
      library,
      engineCard,
      statsFromCard(card.data),
      ctx.data ? { level: ctx.data.level, tags: ctx.data.tags } : null,
    );
  }, [level, lien, band, eff, childId, shown, noEffect, library, engineCard, card.data, ctx.data]);

  const next: GuidanceItem | null = out?.next ?? null;
  const linkSignal = card.data?.content.link_signal || out?.link_signal || 'Il ou elle vous regarde encore ?';

  // Log + speak each new instruction.
  const lastShown = useRef<string | null>(null);
  useEffect(() => {
    if (step !== 'guide' || !next || lastShown.current === next.key) return;
    lastShown.current = next.key;
    setWhy(false);
    log('card_shown', { key: next.key, text: next.text }, { key: next.key, text: next.text });
    if (voiceOn) speak(next.text);
    vibrate(30);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next?.key, step]);

  // Speak the questions when voice is on (drivers).
  useEffect(() => {
    if (!voiceOn) return;
    if (step === 'lien') speak(`Le lien est-il encore là ? ${linkSignal}`);
    if (step === 'level') speak('Quel niveau ?');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const pickLien = (v: Lien) => {
    setLien(v);
    log('lien', { value: v });
    setStep(level ? 'guide' : 'level');
  };
  const pickLevel = (v: Level) => {
    setLevel(v);
    log('level', { value: v });
    setStep('guide');
  };
  const helped = () => {
    if (!next) return;
    log('helped', { key: next.key });
    setShown((s) => [...s, next.key]);
  };
  const noEff = () => {
    if (!next) return;
    log('no_effect', { key: next.key });
    setNoEffect((s) => [...s, next.key]);
  };
  const finish = async () => {
    stopSpeaking();
    if (!momentRef.current) {
      nav(childId ? `/children/${childId}` : '/home');
      return;
    }
    const m = await momentRef.current;
    await endMoment(m);
    nav(`/retour/${m.client_id}`);
  };
  const toggleVoice = () => {
    const v = !voiceOn;
    setVoice(v);
    try {
      localStorage.setItem('relais.voice', v ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (v && next && step === 'guide') speak(next.text);
    else stopSpeaking();
    log('voice', { on: v });
  };

  // ---- call: tap = tel:, long press = SMS ----
  const oc = oncall.data ?? card.data?.who_to_call?.oncall ?? null;
  const phone = oc?.phone;
  const press = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  const smsBody = `Relais : besoin d'aide${name ? ` avec ${name}` : ''}. Niveau ${LEVELS.find((l) => l.key === level)?.label ?? '?'}.`;

  const safety = out?.safety.active || (step === 'guide' && (level === 'red' || lien === 'no'));

  return (
    <div className="fixed inset-0 flex flex-col bg-slate-950 text-slate-50">
      {/* top bar */}
      <div className="flex items-center gap-2 px-3 pb-1 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button className="min-h-[48px] rounded-xl px-3 text-slate-400" onClick={finish} aria-label="Quitter le Mode Relais">
          ✕
        </button>
        <div className="flex-1 truncate text-center text-sm text-slate-400">
          {name ? `${name} · ` : ''}
          {ageBandLabel(band)} · {SETTINGS.find((s) => s.key === eff)?.label}
        </div>
        <button
          className={`min-h-[48px] rounded-xl px-3 text-sm font-semibold ${voiceOn ? 'bg-sky-800 text-white' : 'text-slate-400'}`}
          aria-pressed={voiceOn}
          onClick={toggleVoice}
        >
          🔊 Voix
        </button>
      </div>

      {safety && (
        <div className="mx-3 mb-1 rounded-2xl bg-red-700 p-3">
          <div className="mb-2 text-center text-lg font-bold">Sécurité d'abord</div>
          <div className="grid grid-cols-3 gap-2">
            {['15', '17', '112'].map((n) => (
              <a key={n} href={`tel:${n}`} onClick={() => log('emergency', { number: n })} className="flex min-h-[64px] items-center justify-center rounded-xl bg-white text-2xl font-bold text-red-800">
                {n}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* body */}
      <div className="flex flex-1 flex-col justify-center overflow-y-auto px-5 py-3">
        {step === 'who' && (
          <div>
            <h1 className="mb-2 text-3xl font-bold">Quel âge a l'enfant ?</h1>
            <p className="mb-5 text-slate-400">Enfant que je ne connais pas</p>
            <div className="grid grid-cols-2 gap-3">
              {AGE_BANDS.map((b) => (
                <Big
                  key={b}
                  className="bg-slate-800 text-white"
                  onClick={() => {
                    setAgeBand(b);
                    setStep('lien');
                  }}
                >
                  {ageBandLabel(b)}
                </Big>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap justify-center gap-2" aria-label="Lieu">
              {SETTINGS.map((s) => (
                <button
                  key={s.key}
                  onClick={() => setSetting(s.key)}
                  aria-pressed={eff === s.key}
                  className={`min-h-[48px] rounded-full px-4 text-sm ${eff === s.key ? 'bg-sky-700 text-white' : 'bg-slate-800 text-slate-300'}`}
                >
                  {s.icon} {s.label}
                </button>
              ))}
            </div>
            <Link to="/children" className="mt-6 block text-center text-slate-400 underline">
              Choisir un enfant que je connais
            </Link>
          </div>
        )}

        {step === 'lien' && (
          <div>
            <h1 className="mb-3 text-4xl font-bold leading-tight">Le lien est-il encore là ?</h1>
            <p className="mb-8 text-2xl text-sky-200">{linkSignal}</p>
            <div className="grid grid-cols-2 gap-4">
              <Big className="min-h-[120px] bg-emerald-600 text-white" onClick={() => pickLien('yes')}>
                Oui
              </Big>
              <Big className="min-h-[120px] bg-slate-700 text-white" onClick={() => pickLien('no')}>
                Non
              </Big>
            </div>
            {eff === 'transport' && <p className="mt-6 text-center text-slate-400">Véhicule en route ? Arrêtez-vous d'abord.</p>}
          </div>
        )}

        {step === 'level' && (
          <div>
            <h1 className="mb-6 text-4xl font-bold">Quel niveau ?</h1>
            <div className="space-y-4">
              {LEVELS.map((l) => (
                <Big key={l.key} className={`min-h-[88px] ${l.cls}`} onClick={() => pickLevel(l.key)}>
                  <span aria-hidden>{l.emoji}</span> {l.label}
                </Big>
              ))}
            </div>
            <p className="mt-4 text-center text-sm text-slate-400">Danger : menace, objet, fuite vers la route, se fait du mal.</p>
          </div>
        )}

        {step === 'guide' && (
          <div className="flex flex-col">
            <div className="mb-3 flex justify-center gap-2 text-sm">
              <button className="min-h-[40px] rounded-full bg-slate-800 px-3" onClick={() => setStep('lien')}>
                Lien : {lien === 'yes' ? 'oui' : 'non'}
              </button>
              <button className="min-h-[40px] rounded-full bg-slate-800 px-3" onClick={() => setStep('level')}>
                {LEVELS.find((l) => l.key === level)?.emoji} {LEVELS.find((l) => l.key === level)?.label}
              </button>
            </div>
            {out?.adult_care && (
              <p className="mb-3 rounded-xl bg-sky-950 p-3 text-center text-lg text-sky-100">
                {out.adult_care.icon} {out.adult_care.text}
              </p>
            )}
            {next ? (
              <div className="text-center" aria-live="assertive">
                <div className="mb-3 text-6xl" aria-hidden>
                  {next.icon ?? '👉'}
                </div>
                <p className="mb-2 text-3xl font-bold leading-snug">{next.text}</p>
                {next.subline && <p className="text-xl text-slate-400">{next.subline}</p>}
                {why && <p className="mx-auto mt-4 max-w-md rounded-xl bg-slate-800 p-3 text-base text-slate-200">{next.why}</p>}
              </div>
            ) : (
              <div className="text-center">
                <p className="mb-4 text-3xl font-bold">Appelez un humain.</p>
                <p className="text-xl text-slate-400">Restez présent, à distance. Vous n'êtes pas seul·e.</p>
              </div>
            )}
            {next && (
              <div className="mt-6 grid grid-cols-2 gap-3">
                <Big className="bg-emerald-600 text-white" onClick={helped}>
                  ✓ Ça aide
                </Big>
                <Big className="bg-slate-700 text-white" onClick={noEff}>
                  ✗ Pas d'effet
                </Big>
                <button className="col-span-2 min-h-[48px] text-lg text-sky-300 underline" onClick={() => setWhy((w) => !w)}>
                  Pourquoi ?
                </button>
              </div>
            )}
            <button className="mt-4 min-h-[64px] rounded-2xl border-2 border-emerald-500 text-xl font-bold text-emerald-300" onClick={finish}>
              C'est redescendu
            </button>
          </div>
        )}
      </div>

      {/* bottom bar — always visible */}
      <div className="grid grid-cols-3 gap-2 border-t border-slate-800 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <a
          href={phone ? `tel:${phone}` : 'tel:15'}
          className="flex min-h-[72px] flex-col items-center justify-center rounded-2xl bg-emerald-700 text-lg font-bold text-white select-none"
          onClick={(e) => {
            if (longPressed.current) {
              e.preventDefault();
              longPressed.current = false;
              return;
            }
            log('call', { to: phone ? 'oncall' : '15' });
          }}
          onPointerDown={() => {
            longPressed.current = false;
            press.current = setTimeout(() => {
              longPressed.current = true;
              if (phone) {
                log('sms', {});
                window.location.href = `sms:${phone}?&body=${encodeURIComponent(smsBody)}`;
              }
            }, 700);
          }}
          onPointerUp={() => press.current && clearTimeout(press.current)}
          onPointerLeave={() => press.current && clearTimeout(press.current)}
          onContextMenu={(e) => e.preventDefault()}
        >
          <span aria-hidden>📞</span>
          <span className="text-sm">{oc?.name ? `Appeler ${oc.name.split(' ')[0]}` : 'Appeler'}</span>
        </a>
        <button
          className="flex min-h-[72px] flex-col items-center justify-center rounded-2xl bg-indigo-700 text-lg font-bold text-white"
          onClick={() => {
            setOverlay('bulle');
            log('bulle_start', {});
          }}
        >
          <span aria-hidden>🫧</span>
          <span className="text-sm">Bulle</span>
        </button>
        <button
          className="flex min-h-[72px] flex-col items-center justify-center rounded-2xl bg-sky-700 text-lg font-bold text-white"
          onClick={() => {
            setOverlay('souffle');
            log('souffle', {});
          }}
        >
          <span aria-hidden>🌬</span>
          <span className="text-sm">Souffle</span>
        </button>
      </div>

      {overlay === 'souffle' && <Souffle onClose={() => setOverlay(null)} />}
      {overlay === 'bulle' && (
        <Bulle
          bulle={card.data?.content.bulle}
          onClose={(sec) => {
            setOverlay(null);
            log('bulle_end', { seconds: sec });
          }}
        />
      )}
    </div>
  );
}

