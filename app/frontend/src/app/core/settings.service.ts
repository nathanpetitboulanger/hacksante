import { Injectable, inject } from '@angular/core';
import { EMPTY, Subject, catchError, map, of, switchMap, timer } from 'rxjs';
import { SettingsApi } from './api/settings.api';
import { SettingsDto, TrainingLevel } from './api/models';
import { SessionStore } from './session.store';

/**
 * The one way to change the persona's settings: updates the session at once (labels from /meta
 * re-resolve instantly), then PUT /me/settings. The server builds sentences and the expert
 * `pro` fields from the saved vocabulary level, so once a level change is saved the session's
 * `settingsVersion` is bumped and screens that hold server-built wording refetch (keeping their
 * content on screen meanwhile).
 */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly api = inject(SettingsApi);
  private readonly session = inject(SessionStore);

  /** Level the server is known to build its wording with. */
  private serverLevel: TrainingLevel = this.session.trainingLevel();
  private readonly saves = new Subject<number>();

  constructor() {
    this.saves
      .pipe(
        switchMap((delay) =>
          // No pause: subscribe synchronously, so a save right before session.clear() still goes out.
          (delay > 0 ? timer(delay) : of(0)).pipe(
            switchMap(() => {
              if (!this.session.hasSession()) return EMPTY;
              const sent = this.session.settings();
              return this.api.update(sent).pipe(
                map(() => sent),
                catchError(() => of(null)),
              );
            }),
          ),
        ),
      )
      .subscribe((sent) => {
        if (!sent || sent.trainingLevel === this.serverLevel) return;
        this.serverLevel = sent.trainingLevel;
        this.session.markSettingsSaved();
      });
  }

  /** Header chip and Réglages: switch Simple / Professionnel, saved right away. */
  setTrainingLevel(level: TrainingLevel): void {
    this.session.setTrainingLevel(level);
    this.saves.next(0);
  }

  toggleTrainingLevel(): void {
    this.setTrainingLevel(this.session.isExpert() ? 'novice' : 'expert');
  }

  /** Display and consent switches: saved after a short pause so quick taps make one request. */
  patch(patch: Partial<SettingsDto>, debounceMs = 400): void {
    this.session.patchSettings(patch);
    this.saves.next(debounceMs);
  }

  /** Saves the current settings now (after login, before leaving Réglages). */
  saveNow(): void {
    this.saves.next(0);
  }

  /** A new session starts: the server holds the level the login returned. */
  resetServerLevel(): void {
    this.serverLevel = this.session.trainingLevel();
  }
}
