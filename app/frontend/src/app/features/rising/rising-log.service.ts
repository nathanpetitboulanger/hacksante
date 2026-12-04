import { Injectable, signal } from '@angular/core';
import { GuidanceLevel } from '../../core/api/models';

/** One "Ça aide" / "Pas d'effet" tap. */
export interface TriedAction {
  code: string;
  helped: boolean;
}

/** What the adult tapped during one Ça monte episode; Après turns it into a journal draft. */
export interface RisingLog {
  childId: string | null;
  /** performance.now() at the first tap: real elapsed time, not business time. */
  startedAt: number;
  maxLevel: GuidanceLevel;
  signs: string[];
  tried: TriedAction[];
  /** Plan B was opened (the crisis broke out). */
  planB: boolean;
}

/** An episode older than this starts a fresh log. */
const STALE_MS = 90 * 60 * 1000;

/**
 * In-memory log of the taps in Ça monte → Plan B → Après (SPEC §4.6 "Après: the journal draft
 * prefilled from the taps"). Lives for the app session; reset once the journal is saved.
 */
@Injectable({ providedIn: 'root' })
export class RisingLogService {
  private readonly _log = signal<RisingLog | null>(null);
  readonly log = this._log.asReadonly();

  /** Returns the log of this child's ongoing episode, starting one when needed. */
  ensure(childId: string | null): RisingLog {
    const cur = this._log();
    if (cur && cur.childId === childId && performance.now() - cur.startedAt < STALE_MS) return cur;
    const fresh: RisingLog = { childId, startedAt: performance.now(), maxLevel: 1, signs: [], tried: [], planB: false };
    this._log.set(fresh);
    return fresh;
  }

  level(childId: string | null, level: GuidanceLevel): void {
    const log = this.ensure(childId);
    this._log.set({ ...log, maxLevel: Math.max(log.maxLevel, level) as GuidanceLevel, planB: log.planB || level === 3 });
  }

  signs(childId: string | null, signs: string[]): void {
    const log = this.ensure(childId);
    this._log.set({ ...log, signs: [...signs] });
  }

  tried(childId: string | null, code: string, helped: boolean): void {
    const log = this.ensure(childId);
    const tried = log.tried.filter((t) => t.code !== code);
    this._log.set({ ...log, tried: [...tried, { code, helped }] });
  }

  planB(childId: string | null): void {
    const log = this.ensure(childId);
    this._log.set({ ...log, planB: true, maxLevel: 3 });
  }

  /** Whole minutes since the first tap (at least 1). */
  elapsedMinutes(): number {
    const log = this._log();
    if (!log) return 5;
    return Math.max(1, Math.round((performance.now() - log.startedAt) / 60000));
  }

  reset(): void {
    this._log.set(null);
  }
}
