import { Link, useParams } from 'react-router-dom';
import { useCard, useChild, useChildContext, useChildIncidents, useSaveCard } from '../api/hooks';
import type { Card, CardItem, StrategyStat } from '../api/types';
import { canShare, isAdminish, useSpace } from '../components/SpaceContext';
import { ErrorBox, Loading, MotDuJour, Page, Section } from '../components/ui';
import { OncallLine } from './Children';
import { COMM_MODES, ageBandLabel, childAge, childBand, childName, fmtDate, fmtDateTime, itemKey, itemText, settingLabel } from '../fr';

export function statFor(card: Card | null | undefined, it: CardItem): { helped: number; tried: number } | null {
  if (typeof it !== 'string') {
    const tried = it.stats?.tried ?? it.tried;
    if (typeof tried === 'number' && tried > 0) return { helped: it.stats?.helped ?? it.helped ?? 0, tried };
  }
  const s = card?.stats?.find((x: StrategyStat) => x.strategy_key === itemKey(it));
  return s && s.tried > 0 ? { helped: s.helped, tried: s.tried } : null;
}

function ItemList({ items, ordered, card, withStats }: { items?: CardItem[]; ordered?: boolean; card?: Card | null; withStats?: boolean }) {
  if (!items?.length) return <p className="muted">—</p>;
  const L = ordered ? 'ol' : 'ul';
  return (
    <L className={`space-y-2 ${ordered ? 'list-decimal pl-6' : ''}`}>
      {items.map((it, i) => {
        const st = withStats ? statFor(card, it) : null;
        return (
          <li key={i} className="text-base">
            {typeof it !== 'string' && it.icon ? <span aria-hidden>{it.icon} </span> : null}
            {itemText(it)}
            {st && (
              <span className="ml-2 rounded-full bg-relais-100 px-2 py-0.5 text-xs font-semibold text-relais-900">
                {st.helped}/{st.tried}
              </span>
            )}
          </li>
        );
      })}
    </L>
  );
}

export function ChildCard() {
  const { id = '' } = useParams();
  const { space } = useSpace();
  const child = useChild(id);
  const card = useCard(id);
  const ctx = useChildContext(id);
  const save = useSaveCard(id);
  if (child.isLoading || card.isLoading) return <Loading />;
  if (child.error) return <Page back="/children"><ErrorBox error={child.error} /></Page>;
  const c = child.data!;
  const k = card.data?.content ?? {};
  const age = childAge(c);
  const band = childBand(c);

  return (
    <Page back="/children">
      <header className="mb-4 flex items-center gap-4">
        <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-full bg-relais-100 text-3xl font-bold text-relais-900">
          {c.avatar ?? c.first_name[0]}
        </span>
        <div>
          <h1>{childName(c)}</h1>
          <p className="muted">
            {age != null && `${age} ans · `}
            {band && ageBandLabel(band)}
          </p>
          {c.dev_age_note && <p className="text-sm muted">{c.dev_age_note}</p>}
        </div>
      </header>

      <MotDuJour note={ctx.data} />

      <div className="mb-4 grid grid-cols-2 gap-2">
        <Link to={`/relais?child=${c.id}`} className="btn col-span-2 min-h-[64px] bg-orange-600 text-lg text-white">
          🫶 Ça monte
        </Link>
        <Link to={`/children/${c.id}/prepare`} className="btn-primary">
          ⏱ Préparer (1 min)
        </Link>
        <Link to={`/children/${c.id}/mot`} className="btn-secondary">
          ✏️ Mot du jour
        </Link>
        {canShare(space) && (
          <Link to={`/children/${c.id}/share`} className="btn-secondary">
            🔗 Partager
          </Link>
        )}
        {space?.role !== 'guest' && (
          <Link to={`/children/${c.id}/history`} className="btn-secondary">
            🗒 Historique
          </Link>
        )}
      </div>

      {!card.data ? (
        <p className="card muted">Pas encore de Carte Relais validée pour cet enfant. Les conseils généraux par âge restent disponibles.</p>
      ) : (
        <>
          {card.data.status === 'draft' && (
            <div className="mb-3 rounded-xl bg-amber-100 p-3 text-sm text-amber-950">
              Carte en brouillon : elle ne sera partagée qu'une fois validée.
              {isAdminish(space) && (
                <button className="btn-primary mt-2 w-full" disabled={save.isPending} onClick={() => save.mutate({ content: k, status: 'validated' })}>
                  Valider la carte
                </button>
              )}
            </div>
          )}
          {(k.how_to_talk || c.communication_mode) && (
            <Section title="Comment me parler" icon="💬">
              {c.communication_mode && <p className="mb-1 text-sm muted">{COMM_MODES[c.communication_mode]}</p>}
              <p>{k.how_to_talk}</p>
            </Section>
          )}
          <Section title="Mon signal de lien" icon="👀">
            <p>{k.link_signal || 'Il ou elle vous regarde encore (contact visuel).'}</p>
          </Section>
          <Section title="Mes signaux" icon="📈">
            <p className="mb-2 text-sm muted">Dans l'ordre où ils apparaissent</p>
            <ItemList items={k.signs} ordered />
          </Section>
          <Section title="Ce qui m'apaise" icon="🌿">
            <ItemList items={k.soothers} card={card.data} withStats />
          </Section>
          <Section title="À éviter" icon="🚫">
            <ItemList items={k.avoid} />
          </Section>
          {k.bulle && (k.bulle.url || k.bulle.label || k.bulle.object || k.bulle.topic) && (
            <Section title="Ma bulle" icon="🫧">
              <p>
                {k.bulle.label ?? k.bulle.object ?? k.bulle.topic}
                {k.bulle.duration_min ? ` · ${k.bulle.duration_min} min max` : ''}
              </p>
              {k.bulle.topic && k.bulle.label && <p className="text-sm muted">Sujet : {k.bulle.topic}</p>}
            </Section>
          )}
          {k.triggers && k.triggers.length > 0 && (
            <Section title="Déclencheurs connus" icon="⚡">
              <ItemList items={k.triggers} />
            </Section>
          )}
          {k.routines && (
            <Section title="Routines" icon="🕒">
              <p>{k.routines}</p>
            </Section>
          )}
          {k.in_my_words && (
            <Section title="En mes mots" icon="🗣">
              <p className="text-lg italic">« {k.in_my_words} »</p>
            </Section>
          )}
          {k.team_notes && (
            <Section title="Notes d'équipe" icon="📋">
              <p>{k.team_notes}</p>
            </Section>
          )}
          <h2 className="mb-2 mt-4">Qui appeler</h2>
          <OncallLine />
          {card.data.validated_at && (
            <p className="mt-2 text-center text-xs muted">
              Validée{card.data.validated_by_name ? ` par ${card.data.validated_by_name}` : ''} le {fmtDate(card.data.validated_at)}
            </p>
          )}
        </>
      )}
    </Page>
  );
}

const OUTCOME: Record<string, string> = { deescalated: 'Redescendu', tipped: 'A basculé', unknown: '?' };

export function ChildHistory() {
  const { id = '' } = useParams();
  const child = useChild(id);
  const inc = useChildIncidents(id);
  return (
    <Page title={`Historique${child.data ? ` · ${child.data.first_name}` : ''}`} back={`/children/${id}`}>
      {inc.isLoading && <Loading />}
      <ErrorBox error={inc.error} />
      <ul className="space-y-2">
        {(inc.data ?? []).map((i) => (
          <li key={i.id} className="card">
            <div className="flex justify-between text-sm">
              <span className="font-semibold">{fmtDateTime(i.occurred_at)}</span>
              <span className="muted">
                {settingLabel(i.setting)} · {OUTCOME[i.outcome ?? 'unknown']}
                {i.duration_min ? ` · ${i.duration_min} min` : ''}
              </span>
            </div>
            {i.triggers && i.triggers.length > 0 && <p className="mt-1 text-sm">Déclencheurs : {i.triggers.join(', ')}</p>}
            {i.strategies && i.strategies.length > 0 && (
              <p className="mt-1 text-sm">
                Essayé : {i.strategies.map((s) => `${s.key}${s.helped ? ' ✓' : ''}`).join(', ')}
              </p>
            )}
            {i.narrative && <p className="mt-1 text-sm muted">{i.narrative}</p>}
          </li>
        ))}
        {inc.data?.length === 0 && <li className="muted">Aucun incident.</li>}
      </ul>
    </Page>
  );
}
