import { Injectable, signal } from '@angular/core';

/** Lets any screen open the shell’s assistant panel (the 💬 launcher) in help mode. */
@Injectable({ providedIn: 'root' })
export class AssistantPanelService {
  private readonly _helpRequests = signal(0);
  /** Bumped by each « Je veux de l’aide » tap; the launcher reacts to every new value. */
  readonly helpRequests = this._helpRequests.asReadonly();

  openHelp(): void {
    this._helpRequests.update((n) => n + 1);
  }
}
