import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useCard, useChild, useChildContext } from '../api/hooks';
import { useSpace } from '../components/SpaceContext';
import { Loading, MotDuJour } from '../components/ui';
import { useOncallNow } from '../api/hooks';
import { itemText } from '../fr';
import { statFor } from './ChildCard';

export function PreparePage() {
  const { id = '' } = useParams();
  const { spaceId } = useSpace();
  const child = useChild(id);
  const card = useCard(id);
  const ctx = useChildContext(id);
  const oc = useOncallNow(spaceId);
  const [idx, setIdx] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  if (child.isLoading || card.isLoading) return <Loading />;
  const k = card.data?.content ?? {};
  const name = child.data?.first_name ?? "l'enfant";
  const soothers = [...(k.soothers ?? [])]
    .map((s) => ({ s, st: statFor(card.data, s) }))
    .sort((a, b) => (b.st ? b.st.helped / b.st.tried : 0) - (a.st ? a.st.helped / a.st.tried : 0))
    .slice(0, 3);

  const slides = [
    {
      title: 'Ce que vous allez voir',
      body: (
        <ol className="list-decimal space-y-3 pl-6 text-xl">
          {(k.signs ?? []).slice(0, 5).map((s, i) => (
            <li key={i}>{itemText(s)}</li>
          ))}
          {!k.signs?.length && <li>Agitation, voix qui monte, regard qui fuit.</li>}
        </ol>
      ),
    },
    {
      title: 'Ce que vous faites',
      body: (
        <>
          <ul className="mb-6 space-y-3 text-xl">
            {soothers.map(({ s, st }, i) => (
              <li key={i}>
                ✅ {itemText(s)} {st && <span className="text-sm text-relais-100">({st.helped}/{st.tried})</span>}
              </li>
            ))}
            {!soothers.length && <li>✅ Parlez peu, lentement, voix basse.</li>}
          </ul>
          <ul className="space-y-3 text-xl">
            {(k.avoid ?? []).slice(0, 2).map((s, i) => (
              <li key={i}>🚫 {itemText(s)}</li>
            ))}
          </ul>
        </>
      ),
    },
    {
      title: 'Si ça monte',
      body: (
        <>
          <p className="mb-6 text-xl">Ouvrez le Mode Relais : une consigne à la fois.</p>
          <Link to={`/relais?child=${id}`} className="btn mb-4 min-h-[72px] w-full bg-orange-600 text-xl text-white">
            🫶 Ça monte
          </Link>
          {oc.data?.phone && (
            <a href={`tel:${oc.data.phone}`} className="btn-secondary mb-6 w-full text-slate-900">
              📞 {oc.data.name} (astreinte)
            </a>
          )}
          <p className="text-2xl font-semibold text-relais-100">Restez calme, parlez peu, vous n'êtes pas seul·e.</p>
        </>
      ),
    },
  ];

  const goto = (i: number) => {
    const el = scroller.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-900 text-white">
      <div className="flex items-center gap-2 px-4 pt-4">
        <Link to={`/children/${id}`} className="btn px-3 text-white" aria-label="Fermer">
          ✕
        </Link>
        <div className="flex-1 font-semibold">Préparer · {name}</div>
        <div className="flex gap-1" aria-hidden>
          {slides.map((_, i) => (
            <span key={i} className={`h-2 w-6 rounded-full ${i === idx ? 'bg-relais-100' : 'bg-slate-600'}`} />
          ))}
        </div>
      </div>
      <div className="px-4 pt-3">
        <MotDuJour note={ctx.data} />
      </div>
      <div
        ref={scroller}
        className="flex flex-1 snap-x snap-mandatory overflow-x-auto"
        onScroll={(e) => {
          const el = e.currentTarget;
          setIdx(Math.round(el.scrollLeft / el.clientWidth));
        }}
      >
        {slides.map((s, i) => (
          <section key={i} className="w-full shrink-0 snap-center px-6 py-6" aria-label={`${i + 1} sur 3`}>
            <p className="mb-1 text-sm text-slate-400">{i + 1} / 3</p>
            <h1 className="mb-6 text-3xl">{s.title}</h1>
            {s.body}
          </section>
        ))}
      </div>
      <div className="flex gap-3 p-4">
        <button className="btn flex-1 border border-slate-600 text-white" disabled={idx === 0} onClick={() => goto(idx - 1)}>
          ←
        </button>
        {idx < 2 ? (
          <button className="btn-primary flex-[3]" onClick={() => goto(idx + 1)}>
            Suivant
          </button>
        ) : (
          <Link to={`/children/${id}`} className="btn-primary flex-[3]">
            C'est prêt
          </Link>
        )}
      </div>
    </div>
  );
}
