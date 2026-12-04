import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, isDevMode } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { SessionStore } from './session.store';
import { ToastService } from '../ui/toast/toast.service';

/** Routes that never need (nor reject) a persona. */
const PUBLIC = ['/api/health', '/api/meta', '/api/personas', '/api/auth/demo-login'];

/**
 * Adds `X-Persona: <persona id>` to every /api call once a persona is chosen.
 * On 401 (unknown persona, e.g. after a demo reset) the session is cleared and the user
 * goes back to /bienvenue. Network/server errors show the calm French toast; screens
 * keep their last content (SPEC §7.6).
 */
export const personaInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(SessionStore);
  const router = inject(Router);
  const toast = inject(ToastService);

  const personaId = session.personaId();
  const isApi = req.url.startsWith('/api/');
  const request = isApi && personaId ? req.clone({ setHeaders: { 'X-Persona': personaId } }) : req;

  return next(request).pipe(
    catchError((error: unknown) => {
      if (isApi && error instanceof HttpErrorResponse) {
        if (error.status === 401 && !PUBLIC.some((p) => req.url.startsWith(p))) {
          session.clear();
          void router.navigateByUrl('/bienvenue');
        } else if (isConnectionProblem(error)) {
          toast.connectionProblem();
        }
      }
      return throwError(() => error);
    }),
  );
};

function isConnectionProblem(error: HttpErrorResponse): boolean {
  // In dev without a backend, with-fixture.ts takes over silently: no toast.
  if (isDevMode()) return false;
  return error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504;
}
