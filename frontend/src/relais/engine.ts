// Resolves the local guidance engine.
// The real implementation lives in src/engine/guidance.ts (worker `engine`). It is picked up
// automatically via import.meta.glob when present; otherwise a minimal fallback is used so the
// app still builds and runs.
import * as fallback from './engineFallback';
import type { EngineInput, EngineOutput, GuidanceItem } from './engineFallback';

export type { EngineInput, EngineOutput, GuidanceItem };

type DecideFn = (
  input: EngineInput,
  library: any[],
  card: any | null,
  stats: Record<string, { tried?: number; helped?: number }> | null,
  context: { level?: string | null; tags?: string[] } | null,
) => EngineOutput;

const mods = import.meta.glob('../engine/guidance.ts', { eager: true }) as Record<string, any>;
const real = Object.values(mods)[0] as { decide?: DecideFn; tipsToCards?: (t: any[]) => any[] } | undefined;

export const decide: DecideFn = real?.decide ?? (fallback.decide as DecideFn);
export const tipsToCards: (t: any[]) => any[] = real?.tipsToCards ?? fallback.tipsToCards;
export const usingRealEngine = !!real?.decide;
