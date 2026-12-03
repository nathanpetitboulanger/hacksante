// Lazy-loaded (recharts lives only in this chunk).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useCreateInvite, useInsights } from '../api/hooks';
import type { Insights } from '../api/types';
import { isAdminish, useSpace } from '../components/SpaceContext';
import { ErrorBox, Loading, Page, Section } from '../components/ui';
import { settingLabel } from '../fr';

const toRows = (v: Insights['by_setting'] | Insights['by_trigger'], keyName: string): { name: string; count: number }[] => {
  if (!v) return [];
  if (Array.isArray(v)) return v.map((r: any) => ({ name: String(r[keyName] ?? r.name ?? r.key), count: Number(r.count ?? r.n ?? 0) }));
  return Object.entries(v).map(([name, count]) => ({ name, count: Number(count) }));
};

const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const ACCENT = '#1f8a7d';

function Heatmap({ cells }: { cells: NonNullable<Insights['heatmap']> }) {
  const hours = Array.from({ length: 15 }, (_, i) => i + 7); // 7h..21h
  const max = Math.max(1, ...cells.map((c) => c.count));
  const at = (d: number, h: number) => cells.find((c) => c.weekday === d && c.hour === h)?.count ?? 0;
  return (
    <div className="overflow-x-auto">
      <table className="text-[10px]">
        <thead>
          <tr>
            <th />
            {hours.map((h) => (
              <th key={h} className="w-5 font-normal muted">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {DAYS.map((d, di) => (
            <tr key={d}>
              <th className="pr-1 text-right font-normal muted">{d}</th>
              {hours.map((h) => {
                const n = at(di, h);
                return (
                  <td key={h} title={`${d} ${h}h : ${n}`} className="h-5 w-5 rounded-sm" style={{ background: n ? `rgba(31,138,125,${0.15 + (0.85 * n) / max})` : 'transparent' }}>
                    <span className="sr-only">{n}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HBar({ data }: { data: { name: string; count: number }[] }) {
  if (!data.length) return <p className="muted">Pas assez de données.</p>;
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, data.length * 32)}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
        <CartesianGrid horizontal={false} strokeOpacity={0.2} />
        <XAxis type="number" allowDecimals={false} fontSize={11} />
        <YAxis type="category" dataKey="name" width={120} fontSize={11} />
        <Tooltip />
        <Bar dataKey="count" name="Incidents" fill={ACCENT} radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function Invites() {
  const { spaceId } = useSpace();
  const inv = useCreateInvite(spaceId);
  return (
    <Section title="Inviter" icon="🔑">
      <div className="flex gap-2">
        <button className="btn-secondary flex-1" disabled={inv.isPending} onClick={() => inv.mutate({ role: 'staff', max_uses: 20, days: 7 })}>
          Code équipe
        </button>
        <button className="btn-secondary flex-1" disabled={inv.isPending} onClick={() => inv.mutate({ role: 'family', max_uses: 5, days: 7 })}>
          Code famille
        </button>
      </div>
      {inv.data?.code && (
        <p className="mt-3 text-center font-mono text-3xl font-bold tracking-widest" aria-live="polite">
          {inv.data.code}
        </p>
      )}
      <ErrorBox error={inv.error} />
    </Section>
  );
}

export default function TeamPage() {
  const { space, spaceId } = useSpace();
  const ins = useInsights(spaceId);
  const [tab, setTab] = useState<'insights' | 'admin'>('insights');
  if (!isAdminish(space))
    return (
      <Page title="Équipe">
        <p className="muted">Réservé aux référent·es et administrateur·rices de l'espace.</p>
      </Page>
    );
  const d = ins.data;
  const rate = d?.before_tipping_rate;

  return (
    <Page title="Équipe">
      <div className="mb-4 flex gap-2">
        <button className={tab === 'insights' ? 'chip-on' : 'chip'} onClick={() => setTab('insights')}>
          Pour la réunion d'équipe
        </button>
        <button className={tab === 'admin' ? 'chip-on' : 'chip'} onClick={() => setTab('admin')}>
          Administration
        </button>
      </div>

      {tab === 'admin' ? (
        <>
          <Invites />
          <Section title="Données" icon="📥">
            <Link to="/team/import" className="btn-secondary mb-2 w-full">
              Importer des profils / rapports
            </Link>
            <a href={`/api/spaces/${spaceId}/export/incidents.csv`} className="btn-ghost w-full">
              Exporter les incidents (CSV)
            </a>
          </Section>
        </>
      ) : (
        <>
          <p className="mb-4 text-sm muted">Matière pour les réunions d'équipe, pas de la surveillance. Rien n'est affiché sous 5 observations.</p>
          {ins.isLoading && <Loading />}
          <ErrorBox error={ins.error} />
          {d && (
            <>
              {typeof rate === 'number' && (
                <div className="card mb-3 text-center">
                  <div className="text-4xl font-bold text-relais-700 dark:text-relais-100">{Math.round((rate <= 1 ? rate * 100 : rate))} %</div>
                  <div className="muted">des moments redescendus avant la bascule</div>
                </div>
              )}
              {d.heatmap && d.heatmap.length > 0 && (
                <Section title="Quand ? (jour × heure)" icon="🗓">
                  <Heatmap cells={d.heatmap} />
                </Section>
              )}
              <Section title="Où ?" icon="📍">
                <HBar data={toRows(d.by_setting, 'setting').map((r) => ({ ...r, name: settingLabel(r.name) }))} />
              </Section>
              <Section title="Déclencheurs" icon="⚡">
                <HBar data={toRows(d.by_trigger, 'trigger').slice(0, 10)} />
              </Section>
              {d.strategy_effect && d.strategy_effect.length > 0 && (
                <Section title="Ce qui aide à redescendre" icon="🌿">
                  <ResponsiveContainer width="100%" height={Math.max(140, d.strategy_effect.length * 32)}>
                    <BarChart
                      data={d.strategy_effect.filter((s) => s.n >= 5).map((s) => ({ name: s.label ?? s.key, pct: Math.round((s.rate <= 1 ? s.rate * 100 : s.rate)), n: s.n }))}
                      layout="vertical"
                      margin={{ left: 8, right: 16 }}
                    >
                      <XAxis type="number" domain={[0, 100]} unit=" %" fontSize={11} />
                      <YAxis type="category" dataKey="name" width={130} fontSize={11} />
                      <Tooltip formatter={(v, _n, p: any) => [`${v} % (n=${p.payload.n})`, 'Redescendu']} />
                      <Bar dataKey="pct" fill={ACCENT} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Section>
              )}
              {d.wellbeing_trend && d.wellbeing_trend.length > 0 && (
                <Section title="« Et vous, ça va ? » (anonymisé)" icon="💙">
                  <ResponsiveContainer width="100%" height={180}>
                    <LineChart data={d.wellbeing_trend.map((w) => ({ name: w.period ?? w.week, avg: w.avg }))}>
                      <CartesianGrid strokeOpacity={0.2} />
                      <XAxis dataKey="name" fontSize={11} />
                      <YAxis domain={[1, 5]} fontSize={11} />
                      <Tooltip />
                      <Line type="monotone" dataKey="avg" name="Moyenne" stroke={ACCENT} strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </Section>
              )}
              {d.stale_cards && d.stale_cards.length > 0 && (
                <Section title="Cartes à revoir" icon="🔄">
                  <ul className="space-y-1">
                    {d.stale_cards.slice(0, 15).map((s) => (
                      <li key={s.child_id}>
                        <Link className="underline" to={`/children/${s.child_id}`}>
                          {s.first_name ?? s.child_id}
                        </Link>{' '}
                        <span className="text-sm muted">{s.reason}</span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </>
          )}
        </>
      )}
    </Page>
  );
}
