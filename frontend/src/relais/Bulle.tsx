import { useEffect, useState } from 'react';
import type { Bulle as BulleT } from '../api/types';

/** Returns an embeddable URL for allowlisted domains (YouTube-nocookie, MP4), else null. */
export function embedUrl(url?: string): { kind: 'iframe' | 'video'; src: string } | null {
  if (!url) return null;
  try {
    const u = new URL(url, window.location.origin);
    if (/\.mp4($|\?)/i.test(u.pathname)) return { kind: 'video', src: u.href };
    let id: string | null = null;
    if (u.hostname.endsWith('youtube.com')) id = u.searchParams.get('v') ?? u.pathname.match(/\/embed\/([\w-]+)/)?.[1] ?? null;
    if (u.hostname === 'youtu.be') id = u.pathname.slice(1);
    if (u.hostname.endsWith('youtube-nocookie.com')) id = u.pathname.match(/\/embed\/([\w-]+)/)?.[1] ?? null;
    if (id) return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0` };
  } catch {
    /* ignore */
  }
  return null;
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function Bulle({ bulle, onClose }: { bulle?: BulleT | null; onClose: (elapsedSec: number) => void }) {
  const total = Math.max(1, bulle?.duration_min ?? 5) * 60;
  const [left, setLeft] = useState(total);
  const [started] = useState(Date.now());
  const emb = embedUrl(bulle?.url);

  useEffect(() => {
    const iv = setInterval(() => setLeft(Math.max(0, total - Math.round((Date.now() - started) / 1000))), 1000);
    return () => clearInterval(iv);
  }, [total, started]);

  const soon = left <= 120 && left > 0;
  const done = left === 0;
  const close = () => onClose(Math.round((Date.now() - started) / 1000));

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white" role="dialog" aria-label="Bulle">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="text-2xl" aria-hidden>
          🫧
        </span>
        <span className="flex-1 font-semibold">{bulle?.label ?? bulle?.object ?? 'Bulle'}</span>
        <span className="font-mono text-2xl tabular-nums" aria-live="off">
          {fmt(left)}
        </span>
      </div>
      <div className="h-2 bg-slate-800">
        <div className="h-2 bg-sky-400 transition-all" style={{ width: `${(left / total) * 100}%` }} />
      </div>

      {(soon || done) && (
        <div className={`m-4 rounded-3xl p-6 text-center ${done ? 'bg-amber-200 text-amber-950' : 'bg-sky-200 text-sky-950'}`} aria-live="polite">
          <div className="text-6xl" aria-hidden>
            {done ? '👋' : '⏳'}
          </div>
          <div className="mt-2 text-3xl font-bold">{done ? "C'est fini, on range doucement" : 'Encore 2 minutes'}</div>
        </div>
      )}

      <div className="flex flex-1 items-center justify-center p-4">
        {emb?.kind === 'iframe' && (
          <iframe
            title="Bulle"
            src={emb.src}
            className="aspect-video w-full max-w-3xl rounded-xl"
            allow="autoplay; encrypted-media"
            allowFullScreen
            referrerPolicy="no-referrer"
          />
        )}
        {emb?.kind === 'video' && <video src={emb.src} className="max-h-full w-full max-w-3xl rounded-xl" controls autoPlay playsInline />}
        {!emb && (
          <div className="max-w-md text-center">
            {bulle?.object && <p className="mb-2 text-2xl">🧸 {bulle.object}</p>}
            {bulle?.topic && <p className="mb-4 text-xl text-slate-300">Parlez de : {bulle.topic}</p>}
            {bulle?.url && (
              <a href={bulle.url} target="_blank" rel="noopener noreferrer" className="btn-primary min-h-[64px] w-full text-lg">
                Ouvrir la vidéo / le lien
              </a>
            )}
            {!bulle && <p className="text-xl text-slate-300">Proposez une activité calme, avec une durée annoncée.</p>}
            <p className="mt-4 text-sm text-slate-400">Le minuteur continue ici. Annoncez la fin à l'avance.</p>
          </div>
        )}
      </div>

      <div className="p-4">
        <button className="btn min-h-[64px] w-full border border-slate-600 text-xl text-white" onClick={close}>
          Terminer la Bulle
        </button>
      </div>
    </div>
  );
}
