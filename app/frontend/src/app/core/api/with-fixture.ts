import { isDevMode } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, delay, of, throwError } from 'rxjs';

/**
 * Fixtures while waiting (SPEC §8.1 rule 3).
 *
 * Wraps an API call: in development builds only, when the backend answers
 * 501 (stub) or 404 (route not there yet), or is not reachable at all
 * (status 0, 502, 503, 504, or the dev proxy's bodiless 500), the typed fixture is
 * returned instead. Production builds always rethrow.
 *
 *   this.brief = toSignal(withFixture(this.children.brief(id), BRIEF_FIXTURE));
 *
 * Fixtures live in `features/<x>/<x>.fixture.ts` and are removed at integration (I1).
 */
export function withFixture<T>(call: Observable<T>, fixture: T | (() => T), latencyMs = 250): Observable<T> {
  if (!isDevMode()) return call;
  return call.pipe(
    catchError((error: unknown) => {
      if (!shouldUseFixture(error)) return throwError(() => error);
      const value = typeof fixture === 'function' ? (fixture as () => T)() : fixture;
      const status = error instanceof HttpErrorResponse ? error.status : '?';
      console.debug(`[fixture] ${describe(error)} → fixture (HTTP ${status})`);
      return of(value).pipe(delay(latencyMs));
    }),
  );
}

const FALLBACK_STATUSES = new Set([0, 404, 501, 502, 503, 504]);

function shouldUseFixture(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse)) return false;
  if (FALLBACK_STATUSES.has(error.status)) return true;
  // The dev-server proxy answers a bare 500 (no ProblemDetails body) when the backend is down.
  return error.status === 500 && (error.error === null || typeof error.error === 'string');
}

function describe(error: unknown): string {
  return error instanceof HttpErrorResponse ? (error.url ?? 'request') : 'request';
}
