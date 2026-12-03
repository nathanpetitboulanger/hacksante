import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMe, useSpaces } from '../api/hooks';
import type { Space } from '../api/types';

interface SpaceCtx {
  spaces: Space[];
  space: Space | null;
  spaceId: string | null;
  setSpaceId: (id: string) => void;
  loading: boolean;
}

const Ctx = createContext<SpaceCtx>({ spaces: [], space: null, spaceId: null, setSpaceId: () => {}, loading: true });

const KEY = 'relais.space';

function readStored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function SpaceProvider({ children }: { children: ReactNode }) {
  const me = useMe();
  const spacesQ = useSpaces(!!me.data);
  const [stored, setStored] = useState<string | null>(readStored);
  const spaces = spacesQ.data ?? [];

  const setSpaceId = useCallback((id: string) => {
    setStored(id);
    try {
      localStorage.setItem(KEY, id);
    } catch {
      /* ignore */
    }
  }, []);

  const space = useMemo(() => {
    if (!spaces.length) return null;
    return spaces.find((s) => s.id === stored) ?? spaces.find((s) => s.role !== 'guest') ?? spaces[0];
  }, [spaces, stored]);

  useEffect(() => {
    if (space && space.id !== stored) setSpaceId(space.id);
  }, [space, stored, setSpaceId]);

  const value = useMemo(
    () => ({ spaces, space, spaceId: space?.id ?? null, setSpaceId, loading: me.isLoading || spacesQ.isLoading }),
    [spaces, space, setSpaceId, me.isLoading, spacesQ.isLoading],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useSpace = () => useContext(Ctx);

export const isAdminish = (s: Space | null) => s?.role === 'admin' || s?.role === 'referent';
export const canShare = (s: Space | null) => isAdminish(s) || s?.role === 'family';
export const isFictional = (s: Space | null) => !!s && (s.is_fictional || s.kind === 'demo_sandbox' || s.kind === 'demo_template');
