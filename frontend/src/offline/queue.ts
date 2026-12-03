// Offline write queue for Mode Relais moments: create → events → debrief.
// Ops are persisted and flushed in order; the server moment id is resolved from the client_id.

export type Op =
  | { kind: 'moment'; client_id: string; body: Record<string, unknown> }
  | { kind: 'events'; client_id: string; events: { at: string; type: string; payload?: unknown }[] }
  | { kind: 'debrief'; client_id: string; body: Record<string, unknown> };

export interface QueueState {
  ops: Op[];
  ids: Record<string, string>; // client_id -> server moment id
}

export interface QueueStore {
  load(): Promise<QueueState>;
  save(s: QueueState): Promise<void>;
}

export type Send = (path: string, body: unknown) => Promise<any>;

/** Errors carrying an HTTP status in 400..499 (except 401/408/429) are permanent: the op is dropped. */
function isPermanent(err: any): boolean {
  const s = err?.status;
  return typeof s === 'number' && s >= 400 && s < 500 && ![401, 408, 429].includes(s);
}

export function createQueue(store: QueueStore, send: Send) {
  let lock: Promise<unknown> = Promise.resolve();
  const exclusive = <T>(fn: () => Promise<T>): Promise<T> => {
    const p = lock.then(fn, fn);
    lock = p.catch(() => undefined);
    return p;
  };

  async function enqueue(op: Op) {
    return exclusive(async () => {
      const s = await store.load();
      s.ops.push(op);
      await store.save(s);
    });
  }

  /** Returns the number of ops still pending. */
  async function flush(): Promise<number> {
    return exclusive(async () => {
      const s = await store.load();
      const remaining: Op[] = [];
      let blocked = false;
      for (const op of s.ops) {
        if (blocked) {
          remaining.push(op);
          continue;
        }
        const mid = s.ids[op.client_id];
        if (op.kind !== 'moment' && !mid) {
          // Moment not created yet (earlier failure): keep in order.
          remaining.push(op);
          continue;
        }
        try {
          if (op.kind === 'moment') {
            if (!mid) {
              const res = await send('/moments', { client_id: op.client_id, ...op.body });
              const id = res?.id ?? res?.moment_id;
              if (id) s.ids[op.client_id] = String(id);
              else throw new Error('missing moment id');
            }
          } else if (op.kind === 'events') {
            if (op.events.length) await send(`/moments/${mid}/events`, op.events);
          } else {
            await send(`/moments/${mid}/debrief`, op.body);
          }
        } catch (err) {
          if (isPermanent(err)) continue; // drop poison op
          remaining.push(op);
          blocked = true;
        }
      }
      s.ops = remaining;
      await store.save(s);
      return remaining.length;
    });
  }

  async function pending(): Promise<number> {
    return (await store.load()).ops.length;
  }

  async function serverId(clientId: string): Promise<string | undefined> {
    return (await store.load()).ids[clientId];
  }

  return { enqueue, flush, pending, serverId };
}

export function memoryStore(init?: QueueState): QueueStore {
  let s: QueueState = init ?? { ops: [], ids: {} };
  return {
    load: async () => JSON.parse(JSON.stringify(s)),
    save: async (n) => {
      s = JSON.parse(JSON.stringify(n));
    },
  };
}
