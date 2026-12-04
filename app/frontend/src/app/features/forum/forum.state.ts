import { Injectable, signal } from '@angular/core';
import { ForumSort, PostSummaryDto } from '../../core/api/models';

/**
 * Feed state kept across navigation (feed → thread → back keeps the sort, the topic, the
 * search and shows the last list at once while it refreshes).
 */
@Injectable({ providedIn: 'root' })
export class ForumState {
  /** null until the feed decides its default (Pour vous when a child is selected). */
  readonly sort = signal<ForumSort | null>(null);
  readonly topic = signal<string | null>(null);
  readonly search = signal('');
  /** Last list shown, keyed by its query, for an instant render on return. */
  cache: { key: string; posts: PostSummaryDto[] } | null = null;

  /** Updates a post everywhere it is cached (likes from the thread page). */
  patchPost(id: number, patch: Partial<PostSummaryDto>): void {
    if (!this.cache) return;
    this.cache = { ...this.cache, posts: this.cache.posts.map((p) => (p.id === id ? { ...p, ...patch } : p)) };
  }

  private owner: string | null = null;

  /** Starts fresh when another persona opens the feed. */
  claim(personaId: string | null): void {
    if (personaId !== this.owner) this.reset();
    this.owner = personaId;
  }

  reset(): void {
    this.sort.set(null);
    this.topic.set(null);
    this.search.set('');
    this.cache = null;
  }
}
