import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDeleteAccount, useLogout, useMe } from '../api/hooks';
import { Page, Section, ErrorBox } from '../components/ui';
import { canVibrate } from '../relais/voice';
import { cacheClear } from '../offline/cache';

function pref(k: string, d: string) {
  try {
    return localStorage.getItem(k) ?? d;
  } catch {
    return d;
  }
}
function setPref(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* ignore */
  }
}

export function SettingsPage() {
  const me = useMe();
  const nav = useNavigate();
  const logout = useLogout();
  const del = useDeleteAccount();
  const [voice, setVoice] = useState(pref('relais.voice', '') === '1');
  const [confirm, setConfirm] = useState(false);
  const [cleared, setCleared] = useState(false);

  return (
    <Page title="Profil">
      <Section title={me.data?.display_name ?? ''} icon="👤">
        <p className="muted">{me.data?.identifier}</p>
        {me.data?.role_hint && <p className="text-sm muted">{me.data.role_hint}</p>}
      </Section>
      <Section title="Mode Relais" icon="🫶">
        <label className="flex min-h-[48px] items-center justify-between">
          <span>Voix activée par défaut</span>
          <input
            type="checkbox"
            className="h-6 w-6 accent-relais-700"
            checked={voice}
            onChange={(e) => {
              setVoice(e.target.checked);
              setPref('relais.voice', e.target.checked ? '1' : '0');
            }}
          />
        </label>
        <p className="text-sm muted">Vibrations : {canVibrate() ? 'disponibles' : 'indisponibles sur cet appareil (son à la place)'}</p>
      </Section>
      <Section title="Données hors ligne" icon="📶">
        <button
          className="btn-secondary w-full"
          onClick={async () => {
            await cacheClear();
            setCleared(true);
          }}
        >
          {cleared ? 'Effacées ✓' : 'Effacer les données de cet appareil'}
        </button>
      </Section>
      <button className="btn-secondary mb-3 w-full" onClick={() => logout.mutate(undefined, { onSuccess: () => nav('/', { replace: true }) })}>
        Se déconnecter
      </button>
      {!confirm ? (
        <button className="btn-ghost w-full text-red-700" onClick={() => setConfirm(true)}>
          Supprimer mon compte
        </button>
      ) : (
        <div className="card">
          <p className="mb-3">Supprimer définitivement votre compte ? Vos contributions seront anonymisées.</p>
          <ErrorBox error={del.error} />
          <div className="flex gap-2">
            <button className="btn-secondary flex-1" onClick={() => setConfirm(false)}>
              Annuler
            </button>
            <button className="btn-danger flex-1" disabled={del.isPending} onClick={() => del.mutate(undefined, { onSuccess: () => nav('/', { replace: true }) })}>
              Supprimer
            </button>
          </div>
        </div>
      )}
      <p className="mt-8 text-center text-xs muted">Relais — soutien organisationnel, pas un dispositif médical.</p>
    </Page>
  );
}
