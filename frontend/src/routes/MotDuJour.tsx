import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useChild, usePostContext } from '../api/hooks';
import type { Vigilance } from '../api/types';
import { Chips, ErrorBox, Page } from '../components/ui';
import { CONTEXT_TAGS, VIGILANCE } from '../fr';

export function MotDuJourPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const child = useChild(id);
  const post = usePostContext(id);
  const [level, setLevel] = useState<Vigilance | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState('');
  const toggle = (k: string) => setTags((t) => (t.includes(k) ? t.filter((x) => x !== k) : [...t, k]));

  return (
    <Page title={`Mot du jour${child.data ? ` · ${child.data.first_name}` : ''}`} back={`/children/${id}`}>
      <p className="mb-4 muted">Un niveau de vigilance, sans rien dévoiler. Il expire à minuit.</p>
      <div className="mb-6 space-y-2" role="radiogroup" aria-label="Vigilance">
        {(Object.keys(VIGILANCE) as Vigilance[]).map((l) => (
          <button
            key={l}
            role="radio"
            aria-checked={level === l}
            onClick={() => setLevel(l)}
            className={`btn w-full justify-start py-4 text-lg ${VIGILANCE[l].cls} ${level === l ? 'ring-4 ring-relais-500' : ''}`}
          >
            <span aria-hidden>{VIGILANCE[l].emoji}</span> {VIGILANCE[l].label}
          </button>
        ))}
      </div>
      <h2 className="mb-2">Précisions (facultatif)</h2>
      <div className="mb-6">
        <Chips options={CONTEXT_TAGS} value={tags} onToggle={toggle} />
      </div>
      <label className="label" htmlFor="ft">
        Mot libre (visible uniquement par l'équipe et la famille)
      </label>
      <textarea id="ft" className="input mb-4 min-h-[80px]" maxLength={280} value={text} onChange={(e) => setText(e.target.value)} />
      <ErrorBox error={post.error} />
      <button
        className="btn-primary w-full"
        disabled={!level || post.isPending}
        onClick={() =>
          level && post.mutate({ level, tags, free_text: text.trim() || undefined }, { onSuccess: () => nav(`/children/${id}`) })
        }
      >
        Publier le mot du jour
      </button>
    </Page>
  );
}
