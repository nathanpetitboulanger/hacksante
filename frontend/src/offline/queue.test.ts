import { describe, expect, it } from 'vitest';
import { createQueue, memoryStore } from './queue';

describe('offline moment queue', () => {
  it('flushes create → events → debrief in order with server id mapping', async () => {
    const calls: [string, unknown][] = [];
    const q = createQueue(memoryStore(), async (path, body) => {
      calls.push([path, body]);
      if (path === '/moments') return { id: 'srv-1' };
      return {};
    });
    await q.enqueue({ kind: 'moment', client_id: 'c1', body: { age_band: '7-10', setting: 'transport' } });
    await q.enqueue({ kind: 'events', client_id: 'c1', events: [{ at: 'now', type: 'lien', payload: { value: 'yes' } }] });
    await q.enqueue({ kind: 'debrief', client_id: 'c1', body: { outcome: 'deescalated' } });
    expect(await q.flush()).toBe(0);
    expect(calls.map((c) => c[0])).toEqual(['/moments', '/moments/srv-1/events', '/moments/srv-1/debrief']);
  });

  it('keeps ops when offline and retries later', async () => {
    let online = false;
    const q = createQueue(memoryStore(), async (path) => {
      if (!online) throw new TypeError('Failed to fetch');
      return path === '/moments' ? { id: 'srv-2' } : {};
    });
    await q.enqueue({ kind: 'moment', client_id: 'c2', body: {} });
    await q.enqueue({ kind: 'events', client_id: 'c2', events: [{ at: 'now', type: 'helped' }] });
    expect(await q.flush()).toBe(2);
    online = true;
    expect(await q.flush()).toBe(0);
    expect(await q.serverId('c2')).toBe('srv-2');
  });

  it('drops ops rejected permanently (4xx)', async () => {
    const q = createQueue(memoryStore(), async (path) => {
      if (path === '/moments') return { id: 'srv-3' };
      throw Object.assign(new Error('bad'), { status: 422 });
    });
    await q.enqueue({ kind: 'moment', client_id: 'c3', body: {} });
    await q.enqueue({ kind: 'debrief', client_id: 'c3', body: {} });
    expect(await q.flush()).toBe(0);
  });
});
