import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useCard, useOncallNow } from '../api/hooks';
import { useSpace } from '../components/SpaceContext';
import { Chips, Loading, Page } from '../components/ui';
import { GENERIC_TRIGGERS, fmtTime, itemText } from '../fr';
import { getMoment, saveMoment, submitDebrief, type LocalMoment, type MomentEvent } from '../offline/moments';

const EV_LABEL: Record<string, (e: MomentEvent, m: LocalMoment) => string> = {
  lien: (e) => `Lien : ${e.payload?.value === 'yes' ? 'oui' : 'non'}`,
  level: (e) => `Niveau : ${({ yellow: '🟡 premiers signes', orange: '🟠 ça monte', red: '🔴 danger' } as Record<string, string>)[String(e.payload?.value)] ?? e.payload?.value}`,
  card_shown: (e) => `Consigne : ${e.payload?.text ?? e.payload?.key}`,
  helped: (e, m) => `✓ Ça aide : ${m.labels[String(e.payload?.key)] ?? e.payload?.key}`,
  no_effect: (e, m) => `✗ Pas d'effet : ${m.labels[String(e.payload?.key)] ?? e.payload?.key}`,
  bulle_start: () => '🫧 Bulle lancée',
  bulle_end: (e) => `🫧 Bulle terminée${e.payload?.seconds ? ` (${Math.round(Number(e.payload.seconds) / 60)} min)` : ''}`,
  souffle: () => '🌬 Souffle',
  call: () => '📞 Appel',
  sms: () => '✉️ SMS',
  emergency: (e) => `🚨 Appel ${e.payload?.number}`,
  voice: (e) => `🔊 Voix ${e.payload?.on ? 'activée' : 'coupée'}`,
};

const stripChild = (k: string) => k.replace(/^child:/, '');

export function RetourPage() {
  const { momentId = '' } = useParams();
  const qc = useQueryClient();
  const { spaceId } = useSpace();
  const oncall = useOncallNow(spaceId);
  const [m, setM] = useState<LocalMoment | null | undefined>(undefined);
  const card = useCard(m?.child_id ?? undefined);

  const [hidden, setHidden] = useState<number[]>([]);
  const [outcome, setOutcome] = useState<'deescalated' | 'tipped' | 'unknown'>('deescalated');
  const [duration, setDuration] = useState(5);
  const [helped, setHelped] = useState<string[]>([]);
  const [triggers, setTriggers] = useState<string[]>([]);
  const [otherTrigger, setOtherTrigger] = useState('');
  const [wellbeing, setWellbeing] = useState<number | null>(null);
  const [narrative, setNarrative] = useState('');
  const [state, setState] = useState<'form' | 'sending' | 'done'>('form');
  const [pending, setPending] = useState(0);

  useEffect(() => {
    void getMoment(momentId).then((mm) => {
      setM(mm ?? null);
      if (!mm) return;
      if (mm.debriefed) setState('done');
      const end = mm.ended_at ? Date.parse(mm.ended_at) : Date.now();
      setDuration(Math.max(1, Math.round((end - Date.parse(mm.started_at)) / 60000)));
      setHelped([...new Set(mm.events.filter((e) => e.type === 'helped').map((e) => String(e.payload?.key)))]);
      if (mm.events.some((e) => e.type === 'level' && e.payload?.value === 'red')) setOutcome('tipped');
    });
  }, [momentId]);

  const tried = useMemo(() => {
    if (!m) return [] as { key: string; label: string }[];
    const keys = [
      ...new Set(m.events.filter((e) => ['card_shown', 'helped', 'no_effect'].includes(e.type)).map((e) => String(e.payload?.key))),
    ];
    const opts = keys.map((k) => ({ key: k, label: m.labels[k] ?? k }));
    if (m.events.some((e) => e.type === 'bulle_start')) opts.push({ key: 'bulle', label: '🫧 Bulle' });
    if (m.events.some((e) => e.type === 'souffle')) opts.push({ key: 'souffle', label: '🌬 Souffle (moi)' });
    return opts;
  }, [m]);

  const triggerOpts = useMemo(() => {
    const fromCard = (card.data?.content.triggers ?? []).map(itemText);
    return [...new Set([...fromCard, ...GENERIC_TRIGGERS])].map((t) => ({ key: t, label: t }));
  }, [card.data]);

  if (m === undefined) return <Loading />;
  if (m === null)
    return (
      <Page title="Retour" back="/home">
        <p className="muted">Ce moment n'existe pas sur cet appareil.</p>
      </Page>
    );

  const toggle = (set: React.Dispatch<React.SetStateAction<string[]>>) => (k: string) =>
    set((xs) => (xs.includes(k) ? xs.filter((x) => x !== k) : [...xs, k]));

  const submit = async () => {
    setState('sending');
    const helpedKeys = helped.map(stripChild);
    const triedKeys = tried.map((t) => stripChild(t.key));
    const body = {
      outcome,
      duration_min: duration,
      helped: helpedKeys,
      tried: triedKeys,
      strategies: triedKeys.map((k) => ({ key: k, helped: helpedKeys.includes(k) })),
      triggers: [...triggers, ...(otherTrigger.trim() ? [otherTrigger.trim()] : [])],
      wellbeing,
      narrative: narrative.trim() || undefined,
      timeline: m.events.filter((_, i) => !hidden.includes(i)),
    };
    const left = await submitDebrief(m, body);
    setPending(left);
    setState('done');
    void qc.invalidateQueries({ queryKey: ['card'] });
  };

  if (state === 'done')
    return (
      <Page>
        <div className="py-10 text-center">
          <div className="mb-4 text-6xl" aria-hidden>
            🤝
          </div>
          <h1 className="mb-3">Merci.</h1>
          <p className="mb-6 text-lg">Ce que vous venez de partager aidera la prochaine personne.</p>
          {pending > 0 && <p className="mb-4 text-sm muted">Hors ligne : votre retour sera envoyé dès que possible.</p>}
          {wellbeing != null && wellbeing <= 2 && oncall.data?.phone && (
            <div className="card mb-6 text-left">
              <p className="mb-2 font-semibold">Voulez-vous en parler ?</p>
              <a href={`tel:${oncall.data.phone}`} className="btn-primary w-full">
                📞 Appeler {oncall.data.name}
              </a>
            </div>
          )}
          <Link to={m.child_id ? `/children/${m.child_id}` : '/home'} className="btn-secondary w-full">
            Terminer
          </Link>
        </div>
      </Page>
    );

  return (
    <Page title={`Retour${m.child_name ? ` · ${m.child_name}` : ''}`}>
      <p className="mb-4 muted">45 secondes. Tout est pré-rempli, corrigez si besoin.</p>

      <h2 className="mb-2">Ce qui s'est passé</h2>
      <ol className="card mb-5 space-y-1 text-sm">
        {m.events.map((e, i) =>
          e.type === 'voice' ? null : (
            <li key={i} className={`flex items-start gap-2 ${hidden.includes(i) ? 'line-through opacity-40' : ''}`}>
              <span className="w-16 shrink-0 tabular-nums muted">{fmtTime(e.at).slice(0, 5)}</span>
              <span className="flex-1">{EV_LABEL[e.type]?.(e, m) ?? e.type}</span>
              <button
                className="px-2 text-xs muted underline"
                aria-label={hidden.includes(i) ? 'Rétablir' : 'Retirer'}
                onClick={() => setHidden((h) => (h.includes(i) ? h.filter((x) => x !== i) : [...h, i]))}
              >
                {hidden.includes(i) ? '↺' : '✕'}
              </button>
            </li>
          ),
        )}
        {m.events.length === 0 && <li className="muted">Aucune action enregistrée.</li>}
      </ol>

      <h2 className="mb-2">Issue</h2>
      <div className="mb-3">
        <Chips
          multi={false}
          options={[
            { key: 'deescalated', label: 'Redescendu avant la bascule' },
            { key: 'tipped', label: 'A basculé' },
            { key: 'unknown', label: 'Je ne sais pas' },
          ]}
          value={[outcome]}
          onToggle={(k) => setOutcome(k as typeof outcome)}
        />
      </div>
      <label className="label" htmlFor="dur">
        Durée approximative : {duration} min
      </label>
      <input id="dur" type="range" min={1} max={60} value={duration} onChange={(e) => setDuration(+e.target.value)} className="mb-5 w-full accent-relais-700" />

      {tried.length > 0 && (
        <>
          <h2 className="mb-2">Ce qui a aidé</h2>
          <div className="mb-5">
            <Chips options={tried} value={helped} onToggle={toggle(setHelped)} />
          </div>
        </>
      )}

      <h2 className="mb-2">Déclencheur probable (facultatif)</h2>
      <div className="mb-2">
        <Chips options={triggerOpts} value={triggers} onToggle={toggle(setTriggers)} />
      </div>
      <input className="input mb-5" placeholder="Autre…" value={otherTrigger} onChange={(e) => setOtherTrigger(e.target.value)} />

      <h2 className="mb-2">Et vous, ça va ?</h2>
      <div className="mb-2 grid grid-cols-5 gap-2" role="radiogroup" aria-label="Et vous, ça va ?">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            role="radio"
            aria-checked={wellbeing === n}
            className={`min-h-[56px] rounded-xl text-2xl ${wellbeing === n ? 'bg-relais-700 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
            onClick={() => setWellbeing(n)}
          >
            {['😣', '😕', '😐', '🙂', '😊'][n - 1]}
            <span className="sr-only">{n} sur 5</span>
          </button>
        ))}
      </div>
      {wellbeing != null && wellbeing <= 2 && (
        <div className="mb-3 rounded-xl bg-sky-50 p-3 dark:bg-sky-950">
          <p className="mb-2 font-semibold">Voulez-vous en parler ?</p>
          {oncall.data?.phone ? (
            <a href={`tel:${oncall.data.phone}`} className="btn-primary w-full">
              📞 Appeler {oncall.data.name}
            </a>
          ) : (
            <p className="text-sm">Parlez-en à votre référent·e dès que possible.</p>
          )}
        </div>
      )}

      <label className="label mt-4" htmlFor="nar">
        Un mot (facultatif)
      </label>
      <textarea id="nar" className="input mb-6 min-h-[72px]" value={narrative} onChange={(e) => setNarrative(e.target.value)} />

      <button className="btn-primary w-full py-4 text-lg" disabled={state === 'sending'} onClick={submit}>
        Envoyer le retour
      </button>
      <button
        className="btn-ghost mt-2 w-full"
        onClick={async () => {
          m.debriefed = true;
          await saveMoment(m);
          history.back();
        }}
      >
        Ignorer ce retour
      </button>
    </Page>
  );
}
