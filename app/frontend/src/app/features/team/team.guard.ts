import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStore } from '../../core/session.store';

/** "L'équipe" is for the referent persona only; the others land on Aujourd'hui. */
export const referentGuard: CanActivateFn = () =>
  inject(SessionStore).audience() === 'referent' ? true : inject(Router).createUrlTree(['/aujourdhui']);
