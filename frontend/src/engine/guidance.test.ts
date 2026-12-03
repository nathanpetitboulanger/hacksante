import { describe, expect, it } from 'vitest';
import cases from '../../../shared/engine_cases.json';
import seedLibrary from '../../../backend/app/seed/library.json';
import seedTips from '../../../backend/app/seed/tips.json';
import { decide, tipsToCards, type LibraryCard, type Tip, type EngineInput } from './guidance';

type Case = {
  name: string;
  input: EngineInput;
  library: 'seed' | LibraryCard[];
  tips?: 'seed' | null;
  card?: any;
  stats?: any;
  context?: any;
  expect: {
    not_in?: string[];
    contains?: string[];
    next?: string | null;
    safety_active?: boolean;
    adult_care?: string | null;
    why_contains?: string;
    link_signal?: string;
    snapshot: { next: string | null; alternates: string[]; adult_care: string | null; safety_active: boolean };
  };
};

function runCase(c: Case) {
  let library = c.library === 'seed' ? (seedLibrary as LibraryCard[]) : c.library;
  if (c.tips === 'seed') library = [...library, ...tipsToCards(seedTips as Tip[])];
  return decide(c.input, library, c.card ?? null, c.stats ?? null, c.context ?? null);
}

describe('guidance engine (shared fixtures)', () => {
  for (const c of (cases as unknown as { cases: Case[] }).cases) {
    it(c.name, () => {
      const out = runCase(c);
      const e = c.expect;
      const keys = [...(out.next ? [out.next.key] : []), ...out.alternates.map((a) => a.key)];

      for (const k of e.not_in ?? []) expect(keys).not.toContain(k);
      for (const k of e.contains ?? []) expect(keys).toContain(k);
      if ('next' in e) expect(out.next?.key ?? null).toBe(e.next);
      if ('safety_active' in e) expect(out.safety.active).toBe(e.safety_active);
      if ('adult_care' in e) expect(out.adult_care?.key ?? null).toBe(e.adult_care);
      if (e.why_contains) expect(out.next?.why).toContain(e.why_contains);
      if (e.link_signal) expect(out.link_signal).toBe(e.link_signal);

      expect(out.next?.key ?? null).toBe(e.snapshot.next);
      expect(out.alternates.map((a) => a.key)).toEqual(e.snapshot.alternates);
      expect(out.adult_care?.key ?? null).toBe(e.snapshot.adult_care);
      expect(out.safety.active).toBe(e.snapshot.safety_active);
    });
  }
});
