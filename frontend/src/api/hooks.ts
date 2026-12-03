// TanStack Query hooks for the §9 API contract.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, asList, del, get, post, put, ApiError } from './client';
import { cached, cacheClear } from '../offline/cache';
import type {
  Audience,
  Card,
  Child,
  ContextNote,
  GuidanceCard,
  Incident,
  Insights,
  OncallNow,
  PassCreated,
  PassInfo,
  PassPreview,
  PassRedeemed,
  Space,
  Tip,
  User,
  Vigilance,
} from './types';

// ---------- auth ----------

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        const d = await get<any>('/auth/me');
        return (d?.user ? { ...d.user, memberships: d.memberships ?? d.user.memberships } : d) as User;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
    retry: false,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { identifier: string; password: string }) => post<any>('/auth/login', b),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { identifier: string; display_name: string; password: string; role_hint: string }) =>
      post<any>('/auth/register', b),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await post('/auth/logout').catch(() => undefined);
      await cacheClear();
    },
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(['me'], null);
    },
  });
}

export function useDeleteAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await del('/auth/me');
      await cacheClear();
    },
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(['me'], null);
    },
  });
}

// ---------- spaces ----------

export function useSpaces(enabled = true) {
  return useQuery({
    queryKey: ['spaces'],
    queryFn: () => cached('spaces', async () => asList<any>(await get('/spaces')).map(normSpace)),
    enabled,
  });
}

function normSpace(s: any): Space {
  // Accept either a Space or a Membership-with-space.
  if (s.space) return { ...s.space, role: s.role ?? s.space.role };
  return { ...s, id: s.id ?? s.space_id };
}

export function useCreateDemo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => normSpace(await post<any>('/spaces/demo')),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['spaces'] }),
  });
}

export function useCreateSpace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => normSpace(await post<any>('/spaces', { name })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['spaces'] }),
  });
}

export function useJoinSpace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (code: string) => normSpace(await post<any>('/spaces/join', { code })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['spaces'] }),
  });
}

export function useCreateInvite(sid?: string | null) {
  return useMutation({
    mutationFn: (b: { role: 'staff' | 'family'; max_uses: number; days: number }) =>
      post<{ code: string; expires_at?: string }>(`/spaces/${sid}/invites`, b),
  });
}

export function useMembers(sid?: string | null) {
  return useQuery({
    queryKey: ['members', sid],
    queryFn: async () => asList<any>(await get(`/spaces/${sid}/members`)),
    enabled: !!sid,
    retry: false,
  });
}

// ---------- children & cards ----------

export function useChildren(sid?: string | null, q = '') {
  return useQuery({
    queryKey: ['children', sid, q],
    queryFn: () =>
      cached(`children:${sid}:${q}`, async () =>
        asList<Child>(await get(`/spaces/${sid}/children${q ? `?q=${encodeURIComponent(q)}` : ''}`)),
      ),
    enabled: !!sid,
  });
}

export function useChild(cid?: string) {
  return useQuery({
    queryKey: ['child', cid],
    queryFn: () => cached(`child:${cid}`, () => get<Child>(`/children/${cid}`)),
    enabled: !!cid,
  });
}

export function fetchCard(cid: string) {
  return cached(`card:${cid}`, async () => {
    try {
      const d = await get<any>(`/children/${cid}/card`);
      // Backend returns an envelope {child, audience, card, context, who_to_call, pass}.
      if (d && 'card' in d && !('content' in d)) {
        if (!d.card) return null;
        return { ...d.card, child: d.child, audience: d.audience, context: d.context, who_to_call: d.who_to_call } as Card;
      }
      return d as Card;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  });
}

export function useCard(cid?: string) {
  return useQuery({ queryKey: ['card', cid], queryFn: () => fetchCard(cid!), enabled: !!cid });
}

export function fetchContext(cid: string) {
  return cached(
    `context:${cid}`,
    async () => {
      try {
        const d = await get<any>(`/children/${cid}/context`);
        return (d && d.level ? d : null) as ContextNote | null;
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
    (v) => v?.expires_at,
  );
}

export function useChildContext(cid?: string) {
  return useQuery({ queryKey: ['context', cid], queryFn: () => fetchContext(cid!), enabled: !!cid });
}

export function usePostContext(cid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { level: Vigilance; tags: string[]; free_text?: string }) =>
      post<ContextNote>(`/children/${cid}/context`, b),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['context', cid] });
      qc.invalidateQueries({ queryKey: ['children'] });
    },
  });
}

export function useSaveCard(cid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { content: Card['content']; status: 'draft' | 'validated' }) => put<Card>(`/children/${cid}/card`, b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['card', cid] }),
  });
}

export function useSynthesize(cid: string) {
  return useMutation({ mutationFn: () => post<Card>(`/children/${cid}/card/synthesize`) });
}

export function useChildIncidents(cid?: string) {
  return useQuery({
    queryKey: ['incidents', cid],
    queryFn: async () => asList<Incident>(await get(`/children/${cid}/incidents`)),
    enabled: !!cid,
    retry: false,
  });
}

// ---------- passes ----------

export function useCreatePass() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { child_ids: string[]; audience: Audience; duration: string }) => post<PassCreated>('/passes', b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['passes'] }),
  });
}

export function usePasses(cid?: string) {
  return useQuery({
    queryKey: ['passes', cid],
    queryFn: async () => asList<PassInfo>(await get(`/passes?child_id=${cid}`)),
    enabled: !!cid,
    retry: false,
  });
}

export function useRevokePass() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => del(`/passes/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['passes'] }),
  });
}

export function usePassPreview(token?: string) {
  return useQuery({
    queryKey: ['pass', token],
    queryFn: () => get<PassPreview>(`/passes/${token}`),
    enabled: !!token,
    retry: false,
  });
}

export function useRedeemPass(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => post<PassRedeemed>(`/passes/${token}/redeem`),
    onSuccess: () => qc.invalidateQueries(),
  });
}

// ---------- guidance / on-call ----------

export function fetchLibrary() {
  return cached('library', async () => {
    const d = await get<any>('/guidance/library');
    return asList<GuidanceCard>(d.cards ? d.cards : d);
  });
}

export function useLibrary() {
  return useQuery({ queryKey: ['library'], queryFn: fetchLibrary, staleTime: 10 * 60_000 });
}

export function fetchOncallNow(sid: string) {
  return cached(`oncall:${sid}`, () => get<OncallNow>(`/spaces/${sid}/oncall/now`));
}

export function useOncallNow(sid?: string | null) {
  return useQuery({ queryKey: ['oncall', sid], queryFn: () => fetchOncallNow(sid!), enabled: !!sid, retry: false });
}

// ---------- tips ----------

export function useTips(filters: Record<string, string> = {}) {
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  return useQuery({
    queryKey: ['tips', qs],
    queryFn: () => cached(`tips:${qs}`, async () => asList<Tip>(await get(`/tips${qs ? `?${qs}` : ''}`))),
  });
}

export function useVoteTip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => post(`/tips/${id}/vote`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tips'] }),
  });
}

export function useCreateTip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: Partial<Tip> & { text: string; space_id?: string | null }) => post<Tip>('/tips', b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tips'] }),
  });
}

export function useValidateTip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => post(`/tips/${id}/validate`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tips'] }),
  });
}

// ---------- team ----------

export function useInsights(sid?: string | null) {
  return useQuery({
    queryKey: ['insights', sid],
    queryFn: () => get<Insights>(`/spaces/${sid}/insights`),
    enabled: !!sid,
    retry: false,
  });
}

export function useImport(sid?: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (form: FormData) => api<any>(`/spaces/${sid}/import`, { method: 'POST', form }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['children'] }),
  });
}
