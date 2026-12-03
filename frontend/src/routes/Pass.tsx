import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useChild, useCreatePass, useMe, usePassPreview, usePasses, useRedeemPass, useRevokePass } from '../api/hooks';
import type { Audience, PassCreated } from '../api/types';
import { useSpace } from '../components/SpaceContext';
import { ErrorBox, Loading, Page } from '../components/ui';
import { AUDIENCES, DURATIONS, fmtDateTime } from '../fr';

const passUrl = (p: PassCreated) => {
  if (p.url && /^https?:/.test(p.url)) return p.url;
  return `${window.location.origin}/p/${p.token}`;
};

export function SharePage() {
  const { id = '' } = useParams();
  const child = useChild(id);
  const create = useCreatePass();
  const passes = usePasses(id);
  const revoke = useRevokePass();
  const [audience, setAudience] = useState<Audience>('transport');
  const [duration, setDuration] = useState('today');
  const [created, setCreated] = useState<PassCreated | null>(null);
  const [copied, setCopied] = useState(false);

  return (
    <Page title={`Pass Relais${child.data ? ` · ${child.data.first_name}` : ''}`} back={`/children/${id}`}>
      {!created ? (
        <>
          <h2 className="mb-2">Pour qui ?</h2>
          <div className="mb-5 space-y-2" role="radiogroup">
            {AUDIENCES.map((a) => (
              <button
                key={a.key}
                role="radio"
                aria-checked={audience === a.key}
                onClick={() => setAudience(a.key)}
                className={`w-full rounded-xl border p-3 text-left ${audience === a.key ? 'border-relais-700 bg-relais-50 ring-2 ring-relais-500 dark:bg-slate-800' : 'border-slate-300 dark:border-slate-700'}`}
              >
                <div className="font-semibold">{a.label}</div>
                <div className="text-sm muted">{a.hint}</div>
              </button>
            ))}
          </div>
          <h2 className="mb-2">Combien de temps ?</h2>
          <div className="mb-6 flex flex-wrap gap-2">
            {DURATIONS.map((d) => (
              <button key={d.key} className={duration === d.key ? 'chip-on' : 'chip'} aria-pressed={duration === d.key} onClick={() => setDuration(d.key)}>
                {d.label}
              </button>
            ))}
          </div>
          <p className="mb-3 text-sm muted">Le diagnostic n'est jamais partagé. Chaque lecture est tracée.</p>
          <ErrorBox error={create.error} />
          <button
            className="btn-primary w-full"
            disabled={create.isPending}
            onClick={() => create.mutate({ child_ids: [id], audience, duration }, { onSuccess: setCreated })}
          >
            Créer le Pass (QR)
          </button>
        </>
      ) : (
        <div className="text-center">
          <div className="mx-auto mb-4 inline-block rounded-2xl bg-white p-4">
            <QRCodeSVG value={passUrl(created)} size={240} level="M" />
          </div>
          <p className="mb-1 font-semibold">À scanner avec l'appareil photo du téléphone</p>
          <p className="mb-4 text-sm muted">Valide jusqu'au {fmtDateTime(created.expires_at)}</p>
          <div className="mb-3 break-all rounded-xl bg-slate-100 p-2 text-xs dark:bg-slate-800">{passUrl(created)}</div>
          <button
            className="btn-secondary mb-2 w-full"
            onClick={async () => {
              const url = passUrl(created);
              if (navigator.share) await navigator.share({ title: 'Pass Relais', url }).catch(() => undefined);
              else {
                await navigator.clipboard?.writeText(url).catch(() => undefined);
                setCopied(true);
              }
            }}
          >
            {copied ? 'Lien copié ✓' : 'Partager le lien'}
          </button>
          <button className="btn-ghost w-full" onClick={() => setCreated(null)}>
            Créer un autre Pass
          </button>
        </div>
      )}

      {(passes.data?.length ?? 0) > 0 && (
        <>
          <h2 className="mb-2 mt-8">Passes actifs</h2>
          <ul className="space-y-2">
            {passes.data!
              .filter((p) => !p.revoked_at && Date.parse(p.expires_at) > Date.now())
              .map((p) => (
                <li key={p.id} className="card flex items-center gap-2">
                  <div className="flex-1 text-sm">
                    <div className="font-semibold">{AUDIENCES.find((a) => a.key === p.audience)?.label ?? p.audience}</div>
                    <div className="muted">
                      jusqu'au {fmtDateTime(p.expires_at)} · {p.redeemed_at ? 'utilisé' : 'pas encore utilisé'}
                    </div>
                  </div>
                  <button className="btn-danger px-3 text-sm" disabled={revoke.isPending} onClick={() => revoke.mutate(p.id)}>
                    Révoquer
                  </button>
                </li>
              ))}
          </ul>
        </>
      )}
    </Page>
  );
}

export function RedeemPage() {
  const { token = '' } = useParams();
  const loc = useLocation();
  const nav = useNavigate();
  const me = useMe();
  const preview = usePassPreview(token);
  const redeem = useRedeemPass(token);
  const { setSpaceId } = useSpace();
  const next = encodeURIComponent(loc.pathname);

  const names =
    preview.data?.children?.map((c) => c.first_name).join(', ') ?? preview.data?.child_names?.join(', ') ?? '';
  const issuer = preview.data?.issuer_name ?? preview.data?.issuer;

  return (
    <div className="flex min-h-screen flex-col bg-slate-900 px-6 py-10 text-white">
      <div className="text-2xl font-bold text-relais-100">Relais</div>
      <div className="flex-1 py-8">
        {preview.isLoading ? (
          <Loading />
        ) : preview.error ? (
          <>
            <h1 className="mb-3">Ce Pass n'est plus valide</h1>
            <p className="text-slate-300">Il a peut-être expiré ou été révoqué. Demandez un nouveau QR à la personne qui vous l'a donné.</p>
          </>
        ) : (
          <>
            <p className="text-slate-300">Pass Relais</p>
            <h1 className="mb-3 text-3xl">{names || 'Carte Relais'}</h1>
            {issuer && <p className="text-slate-300">Partagé par {issuer}</p>}
            {preview.data?.expires_at && <p className="text-slate-300">Valide jusqu'au {fmtDateTime(preview.data.expires_at)}</p>}
            <p className="mt-6 text-slate-300">
              Vous allez accéder à ce qu'il faut savoir pour accompagner {names ? names : "l'enfant"} : signes, ce qui apaise, à éviter, qui appeler.
            </p>
          </>
        )}
      </div>
      {!preview.error && !preview.isLoading && (
        <div className="space-y-3">
          {me.isLoading ? null : me.data ? (
            <>
              <ErrorBox error={redeem.error} />
              <button
                className="btn-primary w-full py-4 text-lg"
                disabled={redeem.isPending}
                onClick={() =>
                  redeem.mutate(undefined, {
                    onSuccess: (r) => {
                      if (r?.space_id) setSpaceId(r.space_id);
                      const cid = r?.child_ids?.[0];
                      nav(cid ? `/children/${cid}` : '/home', { replace: true });
                    },
                  })
                }
              >
                Ouvrir la carte
              </button>
            </>
          ) : (
            <>
              <Link to={`/register?next=${next}`} className="btn-primary w-full py-4 text-lg">
                Créer un compte (10 s)
              </Link>
              <Link to={`/login?next=${next}`} className="btn w-full border border-slate-600 text-white">
                J'ai déjà un compte
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}
