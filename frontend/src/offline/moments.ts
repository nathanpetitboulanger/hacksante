// Local Mode Relais moments (timeline for the debrief) + the persisted sync queue.
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { api } from '../api/client';
import { createQueue, type QueueState, type QueueStore } from './queue';

export type MomentEventType =
  | 'lien'
  | 'level'
  | 'card_shown'
  | 'helped'
  | 'no_effect'
  | 'bulle_start'
  | 'bulle_end'
  | 'souffle'
  | 'call'
  | 'sms'
  | 'emergency'
  | 'voice';

export interface MomentEvent {
  at: string;
  type: MomentEventType;
  payload?: Record<string, unknown>;
}

export interface LocalMoment {
  client_id: string;
  space_id?: string | null;
  child_id?: string | null;
  child_name?: string | null;
  age_band: string;
  setting: string;
  started_at: string;
  ended_at?: string | null;
  events: MomentEvent[];
  /** Labels of strategies shown, keyed by strategy key (for debrief chips). */
  labels: Record<string, string>;
  debriefed?: boolean;
}

const MKEY = (id: string) => `relais:moment:${id}`;
const LAST = 'relais:moment:last';
const QKEY = 'relais:queue';

const memFallback = new Map<string, unknown>();
async function iget<T>(k: string): Promise<T | undefined> {
  try {
    return (await idbGet(k)) as T | undefined;
  } catch {
    return memFallback.get(k) as T | undefined;
  }
}
async function iset(k: string, v: unknown) {
  try {
    await idbSet(k, v);
  } catch {
    memFallback.set(k, v);
  }
}

const idbStore: QueueStore = {
  load: async () => (await iget<QueueState>(QKEY)) ?? { ops: [], ids: {} },
  save: (s) => iset(QKEY, s),
};

export const queue = createQueue(idbStore, (path, body) => api(path, { method: 'POST', body }));

export function newClientId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `m-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function startMoment(m: Omit<LocalMoment, 'events' | 'labels' | 'started_at'>): Promise<LocalMoment> {
  const moment: LocalMoment = { ...m, started_at: new Date().toISOString(), events: [], labels: {} };
  await iset(MKEY(moment.client_id), moment);
  await iset(LAST, moment.client_id);
  await queue.enqueue({
    kind: 'moment',
    client_id: moment.client_id,
    body: {
      child_id: m.child_id ?? null,
      age_band: m.age_band,
      setting: m.setting,
      space_id: m.space_id ?? undefined,
      started_at: moment.started_at,
    },
  });
  void syncSoon();
  return moment;
}

export async function getMoment(id: string): Promise<LocalMoment | undefined> {
  return iget<LocalMoment>(MKEY(id));
}

export async function saveMoment(m: LocalMoment) {
  await iset(MKEY(m.client_id), m);
}

/** Appends an event locally (timestamped now) and queues it for sync. */
export async function logEvent(m: LocalMoment, type: MomentEventType, payload?: Record<string, unknown>) {
  const ev: MomentEvent = { at: new Date().toISOString(), type, payload };
  m.events.push(ev);
  await saveMoment(m);
  await queue.enqueue({ kind: 'events', client_id: m.client_id, events: [ev] });
  void syncSoon();
  return ev;
}

export async function endMoment(m: LocalMoment) {
  m.ended_at = new Date().toISOString();
  await saveMoment(m);
}

/** Last moment not yet debriefed, if it started within the last 6 hours. */
export async function pendingDebrief(): Promise<LocalMoment | undefined> {
  const id = await iget<string>(LAST);
  if (!id) return undefined;
  const m = await getMoment(id);
  if (!m || m.debriefed) return undefined;
  if (Date.now() - Date.parse(m.started_at) > 6 * 3600e3) return undefined;
  if (m.events.length === 0) return undefined;
  return m;
}

export async function submitDebrief(m: LocalMoment, body: Record<string, unknown>) {
  m.debriefed = true;
  if (!m.ended_at) m.ended_at = new Date().toISOString();
  await saveMoment(m);
  await queue.enqueue({ kind: 'debrief', client_id: m.client_id, body });
  return syncNow();
}

let backoff = 2000;
let timer: ReturnType<typeof setTimeout> | undefined;

export async function syncNow(): Promise<number> {
  const left = await queue.flush().catch(() => -1);
  if (left === 0) backoff = 2000;
  else {
    backoff = Math.min(backoff * 2, 5 * 60e3);
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), backoff);
  }
  return left;
}

function syncSoon() {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), 300);
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void syncNow());
}
