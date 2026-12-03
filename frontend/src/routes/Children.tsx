import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useChildren, useMe, useOncallNow } from '../api/hooks';
import type { Child } from '../api/types';
import { useSpace } from '../components/SpaceContext';
import { ErrorBox, Loading, Page, VigilanceBadge } from '../components/ui';
import { ageBandLabel, childAge, childBand, childName } from '../fr';

function ChildRow({ c }: { c: Child }) {
  const level = c.context?.level ?? c.context_level;
  const age = childAge(c);
  const band = childBand(c);
  return (
    <li>
      <Link to={`/children/${c.id}`} className="flex min-h-[64px] items-center gap-3 border-b border-slate-200 px-1 py-2 dark:border-slate-800">
        <span
          aria-hidden
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-relais-100 text-lg font-bold text-relais-900"
        >
          {c.avatar ?? c.first_name[0]}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{childName(c)}</span>
          <span className="block text-sm muted">
            {age != null ? `${age} ans` : band ? ageBandLabel(band) : ''}
            {c.has_validated_card === false ? ' · carte à valider' : ''}
          </span>
        </span>
        <VigilanceBadge level={level} small />
        <span aria-hidden className="muted">
          ›
        </span>
      </Link>
    </li>
  );
}

export function OncallLine() {
  const { spaceId } = useSpace();
  const oc = useOncallNow(spaceId);
  if (!oc.data?.phone) return null;
  return (
    <a href={`tel:${oc.data.phone}`} className="card mb-4 flex items-center gap-3">
      <span className="text-2xl" aria-hidden>
        📞
      </span>
      <span className="flex-1">
        <span className="block text-sm muted">Astreinte maintenant</span>
        <span className="block font-semibold">{oc.data.name}</span>
      </span>
      <span className="btn-primary px-3 py-1 text-sm">Appeler</span>
    </a>
  );
}

export function Home() {
  const me = useMe();
  const { spaceId, space } = useSpace();
  const children = useChildren(spaceId);
  const list = children.data ?? [];
  const flagged = list.filter((c) => (c.context?.level ?? c.context_level) && (c.context?.level ?? c.context_level) !== 'green');
  return (
    <Page>
      <h1 className="mb-1">Bonjour {me.data?.display_name?.split(' ')[0]}</h1>
      <p className="mb-4 muted">{space?.name}</p>

      <Link to="/relais" className="mb-4 flex min-h-[88px] items-center justify-center gap-3 rounded-2xl bg-orange-600 text-2xl font-bold text-white shadow active:scale-[0.99]">
        <span aria-hidden>🫶</span> Ça monte
      </Link>

      <OncallLine />

      {flagged.length > 0 && (
        <>
          <h2 className="mb-2">Mots du jour</h2>
          <ul className="card mb-4 py-1">
            {flagged.map((c) => (
              <ChildRow key={c.id} c={c} />
            ))}
          </ul>
        </>
      )}

      <div className="mb-2 flex items-center justify-between">
        <h2>{space?.role === 'guest' ? 'Mes passes' : 'Enfants'}</h2>
        <Link to="/children" className="text-sm font-semibold text-relais-700 dark:text-relais-100">
          Tout voir →
        </Link>
      </div>
      {children.isLoading && <Loading />}
      <ErrorBox error={children.error} />
      <ul className="card py-1">
        {list.slice(0, 8).map((c) => (
          <ChildRow key={c.id} c={c} />
        ))}
        {!children.isLoading && list.length === 0 && <li className="py-4 text-center muted">Aucun enfant pour l'instant.</li>}
      </ul>
    </Page>
  );
}

export function ChildrenList() {
  const { spaceId } = useSpace();
  const [q, setQ] = useState('');
  const children = useChildren(spaceId, q);
  return (
    <Page title="Enfants">
      <input className="input mb-3" type="search" placeholder="Rechercher un prénom…" aria-label="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} />
      {children.isLoading && <Loading />}
      <ErrorBox error={children.error} />
      <ul className="card py-1">
        {(children.data ?? []).map((c) => (
          <ChildRow key={c.id} c={c} />
        ))}
        {children.data?.length === 0 && <li className="py-4 text-center muted">Aucun résultat.</li>}
      </ul>
    </Page>
  );
}
