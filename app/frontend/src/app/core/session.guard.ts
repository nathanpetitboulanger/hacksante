import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStore } from './session.store';

/** No session → /bienvenue. */
export const sessionGuard: CanActivateFn = () => {
  const session = inject(SessionStore);
  return session.hasSession() ? true : inject(Router).createUrlTree(['/bienvenue']);
};

/** Default route: /aujourdhui with a session, else /bienvenue (Angular 17 has no redirectTo functions). */
export const landingRedirect: CanActivateFn = () => {
  const session = inject(SessionStore);
  return inject(Router).createUrlTree([session.hasSession() ? '/aujourdhui' : '/bienvenue']);
};
