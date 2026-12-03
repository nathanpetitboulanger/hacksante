import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { fetchCard, fetchContext, fetchLibrary, fetchOncallNow, useMe } from './api/hooks';
import { asList, get } from './api/client';
import type { Child } from './api/types';
import { AppLayout, RequireAuth } from './components/Layout';
import { SpaceProvider, useSpace } from './components/SpaceContext';
import { Loading } from './components/ui';
import { cacheSet, purgeExpired } from './offline/cache';
import { syncNow } from './offline/moments';
import { ModeRelais } from './relais/ModeRelais';
import { Landing, Login, OnboardingGate, Onboarding, Register } from './routes/Auth';
import { ChildCard, ChildHistory } from './routes/ChildCard';
import { ChildrenList, Home } from './routes/Children';
import { CerclePage } from './routes/Cercle';
import { MotDuJourPage } from './routes/MotDuJour';
import { RedeemPage, SharePage } from './routes/Pass';
import { PreparePage } from './routes/Prepare';
import { RetourPage } from './routes/Retour';
import { SettingsPage } from './routes/Settings';

const TeamPage = lazy(() => import('./routes/Team'));
const ImportPage = lazy(() => import('./routes/Import'));

/** On login and every 10 min online: cache library, on-call, cards and Mots du jour for offline Mode Relais. */
function OfflineSync() {
  const me = useMe();
  const { spaceId, space } = useSpace();
  const qc = useQueryClient();
  useEffect(() => {
    void purgeExpired();
    void syncNow();
  }, []);
  useEffect(() => {
    if (!me.data || !spaceId) return;
    let cancelled = false;
    const run = async () => {
      if (!navigator.onLine) return;
      try {
        await fetchLibrary();
        await fetchOncallNow(spaceId).catch(() => undefined);
        const children = asList<Child>(await get(`/spaces/${spaceId}/children`));
        await cacheSet(`children:${spaceId}:`, children);
        // Guests (pass holders) get everything they can read; members get a first batch.
        const batch = space?.role === 'guest' ? children : children.slice(0, 12);
        for (const c of batch) {
          if (cancelled) return;
          await cacheSet(`child:${c.id}`, c);
          await fetchCard(c.id).catch(() => undefined);
          await fetchContext(c.id).catch(() => undefined);
        }
        void syncNow();
      } catch {
        /* offline or backend not ready */
      }
    };
    const t = setTimeout(run, 1500);
    const iv = setInterval(run, 10 * 60_000);
    return () => {
      cancelled = true;
      clearTimeout(t);
      clearInterval(iv);
    };
  }, [me.data, spaceId, space?.role, qc]);
  return null;
}

export default function App() {
  return (
    <SpaceProvider>
      <OfflineSync />
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/p/:token" element={<RedeemPage />} />
          <Route element={<RequireAuth />}>
            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="/relais" element={<ModeRelais />} />
            <Route path="/children/:id/prepare" element={<PreparePage />} />
            <Route
              element={
                <OnboardingGate>
                  <AppLayout />
                </OnboardingGate>
              }
            >
              <Route path="/home" element={<Home />} />
              <Route path="/children" element={<ChildrenList />} />
              <Route path="/children/:id" element={<ChildCard />} />
              <Route path="/children/:id/mot" element={<MotDuJourPage />} />
              <Route path="/children/:id/share" element={<SharePage />} />
              <Route path="/children/:id/history" element={<ChildHistory />} />
              <Route path="/retour/:momentId" element={<RetourPage />} />
              <Route path="/cercle" element={<CerclePage />} />
              <Route path="/team" element={<TeamPage />} />
              <Route path="/team/import" element={<ImportPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </SpaceProvider>
  );
}
