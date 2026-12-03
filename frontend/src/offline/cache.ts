// IndexedDB cache (idb-keyval) for offline Mode Relais: library, cards, context, on-call.
import { get as idbGet, set as idbSet, del as idbDel, keys as idbKeys } from 'idb-keyval';

interface Entry<T> {
  value: T;
  saved_at: number;
  expires_at?: number | null;
}

const PREFIX = 'relais:';

export async function cacheSet<T>(key: string, value: T, expiresAt?: string | number | null): Promise<void> {
  try {
    const exp = expiresAt == null ? null : typeof expiresAt === 'number' ? expiresAt : Date.parse(expiresAt);
    await idbSet(PREFIX + key, { value, saved_at: Date.now(), expires_at: exp } satisfies Entry<T>);
  } catch {
    /* IndexedDB unavailable (private mode): ignore */
  }
}

export async function cacheGet<T>(key: string): Promise<T | undefined> {
  try {
    const e = (await idbGet(PREFIX + key)) as Entry<T> | undefined;
    if (!e) return undefined;
    if (e.expires_at && e.expires_at < Date.now()) {
      await idbDel(PREFIX + key);
      return undefined;
    }
    return e.value;
  } catch {
    return undefined;
  }
}

/** Purge expired entries (called on app start). */
export async function purgeExpired(): Promise<void> {
  try {
    for (const k of await idbKeys()) {
      if (typeof k !== 'string' || !k.startsWith(PREFIX)) continue;
      const e = (await idbGet(k)) as Entry<unknown> | undefined;
      if (e?.expires_at && e.expires_at < Date.now()) await idbDel(k);
    }
  } catch {
    /* ignore */
  }
}

/** Wipe everything (logout / account deletion). */
export async function cacheClear(): Promise<void> {
  try {
    for (const k of await idbKeys()) if (typeof k === 'string' && k.startsWith(PREFIX)) await idbDel(k);
  } catch {
    /* ignore */
  }
}

/** Fetch from network, write-through to cache, fall back to cache when offline. */
export async function cached<T>(key: string, fetcher: () => Promise<T>, expiresAt?: (v: T) => string | null | undefined): Promise<T> {
  try {
    const v = await fetcher();
    void cacheSet(key, v, expiresAt?.(v) ?? null);
    return v;
  } catch (err) {
    const v = await cacheGet<T>(key);
    if (v !== undefined) return v;
    throw err;
  }
}
