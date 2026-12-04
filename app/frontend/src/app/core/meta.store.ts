import { Injectable, computed, inject, signal } from '@angular/core';
import { CodeFamily, CodeFullDto, MetaDto, PlaceDto, SlotDto, SlotId } from './api/models';
import { MetaApi } from './api/meta.api';
import { withFixture } from './api/with-fixture';
import { META_FIXTURE } from './api/meta.fixture';

/**
 * Reference data from GET /meta (slots, places, units, codes, forum topics, demo clock).
 * Loaded once at startup (APP_INITIALIZER, non-blocking). In dev without a backend,
 * falls back to META_FIXTURE (built from the Excel workbook).
 */
@Injectable({ providedIn: 'root' })
export class MetaStore {
  private readonly api = inject(MetaApi);
  private readonly _meta = signal<MetaDto | null>(null);
  private loading: Promise<MetaDto | null> | null = null;

  readonly meta = this._meta.asReadonly();
  readonly ready = computed(() => this._meta() !== null);
  readonly slots = computed<SlotDto[]>(() => this._meta()?.slots ?? []);
  readonly places = computed<PlaceDto[]>(() => this._meta()?.places ?? []);
  readonly forumTopics = computed(() => this._meta()?.forumTopics ?? []);

  /** code → full entry, across all families. */
  readonly codeIndex = computed(() => {
    const index = new Map<string, CodeFullDto>();
    const codes = this._meta()?.codes;
    if (codes) for (const list of Object.values(codes)) for (const c of list) index.set(c.code, c);
    return index;
  });

  load(): Promise<MetaDto | null> {
    if (this.loading) return this.loading;
    this.loading = new Promise((resolve) => {
      withFixture(this.api.meta(), META_FIXTURE, 0).subscribe({
        next: (meta) => {
          this._meta.set(meta);
          resolve(meta);
        },
        error: () => {
          this.loading = null; // allow a retry later
          resolve(null);
        },
      });
    });
    return this.loading;
  }

  code(code: string | null | undefined): CodeFullDto | undefined {
    return code ? this.codeIndex().get(code) : undefined;
  }

  family(family: CodeFamily): CodeFullDto[] {
    return this._meta()?.codes[family] ?? [];
  }

  slot(id: SlotId | string | null | undefined): SlotDto | undefined {
    return this.slots().find((s) => s.id === id);
  }

  place(id: string | null | undefined): PlaceDto | undefined {
    return this.places().find((p) => p.id === id);
  }
}
