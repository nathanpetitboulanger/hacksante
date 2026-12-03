import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useCreateDemo, useCreateSpace, useJoinSpace, useLogin, useMe, useRegister } from '../api/hooks';
import { useSpace } from '../components/SpaceContext';
import { ErrorBox, Loading, Page } from '../components/ui';
import { ROLE_HINTS } from '../fr';

function safeNext(n: string | null, fallback: string) {
  return n && n.startsWith('/') && !n.startsWith('//') ? n : fallback;
}

export function Landing() {
  const me = useMe();
  if (me.data) return <Navigate to="/home" replace />;
  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-900 px-6 py-10 text-white">
      <div>
        <div className="text-3xl font-bold text-relais-100">Relais</div>
        <p className="mt-10 text-4xl font-bold leading-tight">Quand ça monte, vous n'êtes plus seul·e.</p>
        <p className="mt-4 text-lg text-slate-300">
          Le bon geste, au bon moment, transmis par celles et ceux qui connaissent l'enfant.
        </p>
        <ul className="mt-8 space-y-2 text-slate-200">
          <li>🗂 Avant : la Carte Relais et un brief d'une minute</li>
          <li>🫶 Pendant : une consigne à la fois, et un humain à appeler</li>
          <li>📝 Après : un retour de 45 secondes</li>
        </ul>
      </div>
      <div className="mt-10 space-y-3">
        <Link to="/register" className="btn-primary w-full text-lg">
          Créer un compte
        </Link>
        <Link to="/login" className="btn w-full border border-slate-600 text-lg text-white">
          Se connecter
        </Link>
        <p className="text-center text-xs text-slate-400">Démo avec données fictives. Pas un dispositif médical.</p>
      </div>
    </div>
  );
}

export function Login() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const login = useLogin();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const next = safeNext(params.get('next'), '/home');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    login.mutate({ identifier: identifier.trim(), password }, { onSuccess: () => nav(next, { replace: true }) });
  };
  return (
    <Page title="Se connecter" back="/">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="id">
            Identifiant (e-mail ou nom d'utilisateur)
          </label>
          <input id="id" className="input" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="pw">
            Mot de passe
          </label>
          <input id="pw" type="password" className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        <ErrorBox error={login.error} />
        <button className="btn-primary w-full" disabled={login.isPending}>
          {login.isPending ? 'Connexion…' : 'Se connecter'}
        </button>
        <p className="text-center text-sm">
          Pas encore de compte ?{' '}
          <Link className="font-semibold text-relais-700 underline dark:text-relais-100" to={`/register?next=${encodeURIComponent(next)}`}>
            Créer un compte
          </Link>
        </p>
      </form>
    </Page>
  );
}

export function Register() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const reg = useRegister();
  const [f, setF] = useState({ identifier: '', display_name: '', password: '', role_hint: 'pro' });
  const next = params.get('next');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    reg.mutate(
      { ...f, identifier: f.identifier.trim() },
      { onSuccess: () => nav(safeNext(next, '/onboarding'), { replace: true }) },
    );
  };
  return (
    <Page title="Créer un compte" back="/">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="id">
            Identifiant (e-mail ou nom d'utilisateur)
          </label>
          <input id="id" className="input" autoComplete="username" minLength={3} value={f.identifier} onChange={(e) => setF({ ...f, identifier: e.target.value })} required />
          <p className="mt-1 text-xs muted">Aucune vérification, aucun e-mail envoyé.</p>
        </div>
        <div>
          <label className="label" htmlFor="dn">
            Prénom ou nom affiché
          </label>
          <input id="dn" className="input" autoComplete="name" value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} required />
        </div>
        <div>
          <label className="label" htmlFor="pw">
            Mot de passe (8 caractères minimum)
          </label>
          <input id="pw" type="password" minLength={8} className="input" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
        </div>
        <div>
          <span className="label">Vous êtes…</span>
          <div className="flex flex-wrap gap-2">
            {ROLE_HINTS.map((r) => (
              <button type="button" key={r.key} className={f.role_hint === r.key ? 'chip-on' : 'chip'} aria-pressed={f.role_hint === r.key} onClick={() => setF({ ...f, role_hint: r.key })}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <ErrorBox error={reg.error} />
        <button className="btn-primary w-full" disabled={reg.isPending}>
          {reg.isPending ? 'Création…' : 'Créer mon compte'}
        </button>
        <p className="text-center text-sm">
          Déjà un compte ?{' '}
          <Link className="font-semibold text-relais-700 underline dark:text-relais-100" to={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`}>
            Se connecter
          </Link>
        </p>
      </form>
    </Page>
  );
}

export function Onboarding() {
  const nav = useNavigate();
  const { setSpaceId } = useSpace();
  const demo = useCreateDemo();
  const create = useCreateSpace();
  const join = useJoinSpace();
  const [mode, setMode] = useState<'create' | 'join' | null>(null);
  const [val, setVal] = useState('');
  const go = (s: { id: string }) => {
    if (s?.id) setSpaceId(s.id);
    nav('/home', { replace: true });
  };
  const busy = demo.isPending || create.isPending || join.isPending;
  return (
    <Page title="Bienvenue">
      <p className="mb-6 muted">Comment voulez-vous commencer ?</p>
      <button className="btn-primary mb-1 w-full py-5 text-lg" disabled={busy} onClick={() => demo.mutate(undefined, { onSuccess: go })}>
        {demo.isPending ? 'Préparation de votre DITEP de démo…' : '✨ Explorer la démo'}
      </button>
      <p className="mb-6 text-sm muted">Votre copie personnelle du DITEP fictif « Les Tilleuls » : 80 enfants, astreinte, savoirs.</p>
      <ErrorBox error={demo.error} />

      <button className="btn-secondary mb-3 w-full" onClick={() => setMode('create')}>
        🏢 Créer ma structure
      </button>
      <button className="btn-secondary mb-3 w-full" onClick={() => setMode('join')}>
        🔑 Rejoindre avec un code
      </button>
      {mode && (
        <form
          className="card mt-2 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (mode === 'create') create.mutate(val.trim(), { onSuccess: go });
            else join.mutate(val.trim().toUpperCase(), { onSuccess: go });
          }}
        >
          <label className="label" htmlFor="v">
            {mode === 'create' ? 'Nom de la structure' : "Code d'invitation (6 caractères)"}
          </label>
          <input id="v" className="input" value={val} onChange={(e) => setVal(e.target.value)} maxLength={mode === 'join' ? 6 : 120} required />
          <ErrorBox error={create.error || join.error} />
          <button className="btn-primary w-full" disabled={busy}>
            {mode === 'create' ? 'Créer' : 'Rejoindre'}
          </button>
        </form>
      )}
    </Page>
  );
}

export function OnboardingGate({ children }: { children: React.ReactNode }) {
  const { spaces, loading } = useSpace();
  if (loading) return <Loading />;
  if (!spaces.length) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}
