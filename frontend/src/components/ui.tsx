import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { ContextNote, Vigilance } from '../api/types';
import { VIGILANCE, contextTagLabel } from '../fr';

export function Page({ title, back, children, actions }: { title?: string; back?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-6 pt-4">
      {(title || back) && (
        <div className="mb-4 flex items-center gap-2">
          {back && (
            <Link to={back} className="btn-ghost -ml-3 px-3" aria-label="Retour">
              ←
            </Link>
          )}
          {title && <h1 className="flex-1">{title}</h1>}
          {actions}
        </div>
      )}
      {children}
    </div>
  );
}

export function Loading({ label = 'Chargement…' }: { label?: string }) {
  return (
    <p className="muted py-8 text-center" role="status">
      {label}
    </p>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = error instanceof Error ? error.message : String(error);
  return (
    <p className="my-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">
      {msg}
    </p>
  );
}

export function Section({ title, icon, children }: { title: string; icon?: string; children: ReactNode }) {
  return (
    <section className="card mb-3">
      <h2 className="mb-2 flex items-center gap-2">
        {icon && <span aria-hidden>{icon}</span>}
        {title}
      </h2>
      {children}
    </section>
  );
}

export function VigilanceBadge({ level, small }: { level?: Vigilance | null; small?: boolean }) {
  if (!level) return null;
  const v = VIGILANCE[level];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${small ? 'text-xs' : 'text-sm'} ${v.cls}`}>
      <span aria-hidden>{v.emoji}</span>
      {small ? null : v.label}
      {small && <span className="sr-only">{v.label}</span>}
    </span>
  );
}

export function MotDuJour({ note }: { note?: ContextNote | null }) {
  if (!note) return null;
  const v = VIGILANCE[note.level];
  return (
    <div className={`mb-3 rounded-2xl p-3 ${v.cls}`}>
      <div className="text-sm font-semibold">Mot du jour</div>
      <div className="text-lg font-semibold">
        {v.emoji} {v.label}
      </div>
      {note.tags?.length > 0 && <div className="mt-1">{note.tags.map(contextTagLabel).join(' · ')}</div>}
      {note.free_text && <div className="mt-1 text-sm italic">« {note.free_text} »</div>}
    </div>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onToggle,
  multi = true,
}: {
  options: { key: T; label: string }[];
  value: T[];
  onToggle: (k: T) => void;
  multi?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2" role={multi ? 'group' : 'radiogroup'}>
      {options.map((o) => {
        const on = value.includes(o.key);
        return (
          <button
            key={o.key}
            type="button"
            className={on ? 'chip-on' : 'chip'}
            aria-pressed={multi ? on : undefined}
            role={multi ? undefined : 'radio'}
            aria-checked={multi ? undefined : on}
            onClick={() => onToggle(o.key)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
