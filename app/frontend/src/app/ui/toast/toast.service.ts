import { Injectable, signal } from '@angular/core';
import { Tone } from '../../core/api/models';

export interface Toast {
  id: number;
  text: string;
  tone: Tone;
  icon?: string;
  actionLabel?: string;
  action?: () => void;
  durationMs: number;
}

export type ToastInput = Partial<Omit<Toast, 'id' | 'text'>>;

/**
 * Toasts shown by <ui-toast> (bottom, above the tab bar, aria-live="polite").
 *   inject(ToastService).show('C’est noté. Merci, ça aidera la prochaine personne.', { tone: 'calm' });
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private seq = 0;
  private readonly _toasts = signal<Toast[]>([]);
  readonly toasts = this._toasts.asReadonly();
  private lastConnectionToastAt = 0;

  show(text: string, opts: ToastInput = {}): number {
    const toast: Toast = { id: ++this.seq, text, tone: 'neutral', durationMs: 3600, ...opts };
    this._toasts.update((list) => [...list.slice(-2), toast]);
    if (toast.durationMs > 0) setTimeout(() => this.dismiss(toast.id), toast.durationMs);
    return toast.id;
  }

  success(text: string, opts: ToastInput = {}): number {
    return this.show(text, { tone: 'calm', icon: 'check-circle-2', ...opts });
  }

  dismiss(id: number): void {
    this._toasts.update((list) => list.filter((t) => t.id !== id));
  }

  /** "Connexion difficile. On réessaie." — at most once every 8 s. */
  connectionProblem(retry?: () => void): void {
    const now = performance.now();
    if (now - this.lastConnectionToastAt < 8000) return;
    this.lastConnectionToastAt = now;
    this.show('Connexion difficile. On réessaie.', {
      tone: 'watch',
      icon: 'wifi-off',
      actionLabel: retry ? 'Réessayer' : undefined,
      action: retry,
      durationMs: 5000,
    });
  }
}
