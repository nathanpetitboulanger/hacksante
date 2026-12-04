import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import {
  ChildSummaryDto,
  PersonaDto,
  SessionDto,
  SettingsDto,
  TrainingLevel,
} from './api/models';

const STORAGE_KEY = 'relais.session.v1';

export const DEFAULT_SETTINGS: SettingsDto = {
  trainingLevel: 'novice',
  largeText: false,
  reducedMotion: false,
  legibleFont: false,
  consents: { audio: false, location: false, shareCircle: false, imageRights: false },
};

interface PersistedSession {
  persona: PersonaDto | null;
  settings: SettingsDto;
  children: ChildSummaryDto[];
  selectedChildId: string | null;
  consentAnswered: boolean;
}

/**
 * Session state (signals + localStorage): persona, settings, children, selected child.
 * Also mirrors the display settings on the document:
 *   <html data-text="large" data-motion="reduced">, <body data-font="legible">.
 * Server sync of settings goes through SettingsService (core/settings.service.ts), so this
 * store stays free of HTTP and can be read by the persona interceptor.
 */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly doc = inject(DOCUMENT);

  private readonly _persona = signal<PersonaDto | null>(null);
  private readonly _settings = signal<SettingsDto>(DEFAULT_SETTINGS);
  private readonly _children = signal<ChildSummaryDto[]>([]);
  private readonly _selectedChildId = signal<string | null>(null);
  private readonly _consentAnswered = signal(false);
  private readonly _settingsVersion = signal(0);

  readonly persona = this._persona.asReadonly();
  readonly settings = this._settings.asReadonly();
  readonly children = this._children.asReadonly();
  readonly selectedChildId = this._selectedChildId.asReadonly();
  /** True once the persona answered the consent sheet ("Accepter" or "Tout refuser"). */
  readonly consentAnswered = this._consentAnswered.asReadonly();
  /**
   * Bumped each time a vocabulary change is saved on the server. Loaders that show
   * server-built wording (brief, episodes, insights) read it so they refetch, without reload.
   */
  readonly settingsVersion = this._settingsVersion.asReadonly();

  readonly hasSession = computed(() => this._persona() !== null);
  readonly personaId = computed(() => this._persona()?.id ?? null);
  readonly audience = computed(() => this._persona()?.audience ?? null);
  readonly trainingLevel = computed<TrainingLevel>(() => this._settings().trainingLevel);
  readonly isExpert = computed(() => this._settings().trainingLevel === 'expert');
  readonly hasSeveralChildren = computed(() => this._children().length > 1);
  readonly selectedChild = computed<ChildSummaryDto | null>(() => {
    const id = this._selectedChildId();
    const list = this._children();
    return list.find((c) => c.id === id) ?? list[0] ?? null;
  });

  constructor() {
    this.restore();
    effect(() => this.persist());
    effect(() => this.applyDisplaySettings(this._settings()));
  }

  /** Starts a session from POST /auth/demo-login. */
  start(session: SessionDto): void {
    this._persona.set(session.persona);
    this._settings.set({ ...DEFAULT_SETTINGS, ...session.settings });
    this._children.set(session.children);
    this._selectedChildId.set(session.defaultChildId ?? session.children[0]?.id ?? null);
    this._consentAnswered.set(false);
  }

  /** Clears everything (change of profile). */
  clear(): void {
    this._persona.set(null);
    this._settings.set(DEFAULT_SETTINGS);
    this._children.set([]);
    this._selectedChildId.set(null);
    this._consentAnswered.set(false);
  }

  setChildren(children: ChildSummaryDto[]): void {
    this._children.set(children);
    if (!children.some((c) => c.id === this._selectedChildId())) {
      this._selectedChildId.set(children[0]?.id ?? null);
    }
  }

  selectChild(childId: string): void {
    if (this._children().some((c) => c.id === childId)) this._selectedChildId.set(childId);
  }

  /** Local, optimistic update. Use SettingsService to also save it on the server. */
  patchSettings(patch: Partial<SettingsDto>): void {
    this._settings.update((s) => ({ ...s, ...patch, consents: { ...s.consents, ...(patch.consents ?? {}) } }));
  }

  setTrainingLevel(level: TrainingLevel): void {
    this.patchSettings({ trainingLevel: level });
  }

  /** Called by SettingsService once the server builds its wording with the new level. */
  markSettingsSaved(): void {
    this._settingsVersion.update((v) => v + 1);
  }

  markConsentAnswered(): void {
    this._consentAnswered.set(true);
  }

  // ---------------------------------------------------------------- storage

  private restore(): void {
    try {
      const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw) as Partial<PersistedSession>;
      this._persona.set(s.persona ?? null);
      this._settings.set({ ...DEFAULT_SETTINGS, ...(s.settings ?? {}) });
      this._children.set(s.children ?? []);
      this._selectedChildId.set(s.selectedChildId ?? null);
      this._consentAnswered.set(!!s.consentAnswered);
    } catch {
      /* storage unavailable or corrupted: start fresh */
    }
  }

  private persist(): void {
    const state: PersistedSession = {
      persona: this._persona(),
      settings: this._settings(),
      children: this._children(),
      selectedChildId: this._selectedChildId(),
      consentAnswered: this._consentAnswered(),
    };
    try {
      if (state.persona) globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
      else globalThis.localStorage?.removeItem(STORAGE_KEY);
    } catch {
      /* private mode: session lives in memory only */
    }
  }

  private applyDisplaySettings(s: SettingsDto): void {
    const html = this.doc.documentElement;
    const body = this.doc.body;
    toggleAttr(html, 'data-text', s.largeText ? 'large' : null);
    toggleAttr(html, 'data-motion', s.reducedMotion ? 'reduced' : null);
    // On <body>, not <html>: see the note in styles/base.css.
    if (body) toggleAttr(body, 'data-font', s.legibleFont ? 'legible' : null);
  }
}

function toggleAttr(el: Element, name: string, value: string | null): void {
  if (value === null) el.removeAttribute(name);
  else el.setAttribute(name, value);
}
