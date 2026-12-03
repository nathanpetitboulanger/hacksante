import { useState } from 'react';
import { useCreateTip, useTips, useValidateTip, useVoteTip } from '../api/hooks';
import { isAdminish, useSpace } from '../components/SpaceContext';
import { ErrorBox, Loading, Page } from '../components/ui';
import { AGE_BANDS, SETTINGS, ageBandLabel } from '../fr';
import { OncallLine } from './Children';

export function CerclePage() {
  const { space, spaceId } = useSpace();
  const [age, setAge] = useState('');
  const [setting, setSetting] = useState('');
  const tips = useTips({ age, setting });
  const vote = useVoteTip();
  const validate = useValidateTip();
  const create = useCreateTip();
  const [voted, setVoted] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [writing, setWriting] = useState(false);

  return (
    <Page title="Le Cercle">
      <h2 className="mb-2">Astreinte</h2>
      <OncallLine />

      <div className="mb-2 mt-6 flex items-center justify-between">
        <h2>Savoirs d'expérience</h2>
        <button className="btn-ghost text-sm" onClick={() => setWriting((w) => !w)}>
          + Partager
        </button>
      </div>
      {writing && (
        <form
          className="card mb-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate(
              { text: draft.trim(), space_id: spaceId, age_bands: age ? [age] : [], settings: setting ? [setting] : [] },
              {
                onSuccess: () => {
                  setDraft('');
                  setWriting(false);
                },
              },
            );
          }}
        >
          <label className="label" htmlFor="tip">
            Ce qui a marché pour vous (280 caractères)
          </label>
          <textarea id="tip" className="input mb-2 min-h-[80px]" maxLength={280} value={draft} onChange={(e) => setDraft(e.target.value)} required />
          <p className="mb-2 text-xs muted">Il sera relu par un·e référent·e avant d'être mis en avant.</p>
          <ErrorBox error={create.error} />
          <button className="btn-primary w-full" disabled={create.isPending || !draft.trim()}>
            Publier
          </button>
        </form>
      )}
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
        <select className="input w-auto" aria-label="Âge" value={age} onChange={(e) => setAge(e.target.value)}>
          <option value="">Tous âges</option>
          {AGE_BANDS.map((b) => (
            <option key={b} value={b}>
              {ageBandLabel(b)}
            </option>
          ))}
        </select>
        <select className="input w-auto" aria-label="Lieu" value={setting} onChange={(e) => setSetting(e.target.value)}>
          <option value="">Tous lieux</option>
          {SETTINGS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      {tips.isLoading && <Loading />}
      <ErrorBox error={tips.error} />
      <ul className="space-y-3">
        {(tips.data ?? []).map((t) => (
          <li key={t.id} className="card">
            <p className="mb-2 text-lg">« {t.text} »</p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {t.author_badge && <span className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">{t.author_badge}</span>}
              {t.status === 'validated' && <span className="rounded-full bg-relais-100 px-2 py-0.5 text-relais-900">✓ Validé par un référent</span>}
              {t.source_url && (
                <a className="underline" href={t.source_url} target="_blank" rel="noopener noreferrer">
                  Source
                </a>
              )}
              <span className="flex-1" />
              {t.status !== 'validated' && isAdminish(space) && (
                <button className="chip" onClick={() => validate.mutate(t.id)}>
                  Valider
                </button>
              )}
              <button
                className={voted.includes(t.id) ? 'chip-on' : 'chip'}
                disabled={voted.includes(t.id)}
                onClick={() => {
                  setVoted((v) => [...v, t.id]);
                  vote.mutate(t.id);
                }}
              >
                🙏 Ça m'a aidé · {(t.helped_count ?? 0) + (voted.includes(t.id) ? 1 : 0)}
              </button>
            </div>
          </li>
        ))}
        {tips.data?.length === 0 && <li className="muted">Pas encore de savoir pour ces filtres.</li>}
      </ul>
    </Page>
  );
}
