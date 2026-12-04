import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SessionStore } from '../session.store';
import { AssistantReplyDto, ChatMessageDto } from './chat.api';
import { API, seg } from './http';

export interface HelpRequestCreatedDto {
  id: number;
  status: 'open' | 'seen' | 'closed';
  notifiedCount: number;
  greeting: string;
  directCallPhone: string | null;
}

export interface HelpRequestDto {
  id: number;
  status: 'open' | 'seen' | 'closed';
  createdAt: string;
  seenAt: string | null;
}

/** One sentence of a streamed reply. `replace`: drop what was shown for this reply and show `text`. */
export interface AssistantStreamEvent {
  text: string;
  mode: 'ai' | 'scripted' | 'safety';
  replace: boolean;
}

export class HelpStreamError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

/** « Je veux de l’aide » (HelpController): the request, its status and the assistant conversation. */
@Injectable({ providedIn: 'root' })
export class HelpApi {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionStore);

  /** POST /children/{id}/help-requests — notifies everyone who can see the child. */
  create(childId: string): Observable<HelpRequestCreatedDto> {
    return this.http.post<HelpRequestCreatedDto>(`${API}/children/${seg(childId)}/help-requests`, {});
  }

  /** POST /children/{id}/help-requests/prime — warms the model for a fast first reply (creates nothing). */
  prime(childId: string): Observable<unknown> {
    return this.http.post(`${API}/children/${seg(childId)}/help-requests/prime`, {});
  }

  get(id: number): Observable<HelpRequestDto> {
    return this.http.get<HelpRequestDto>(`${API}/help-requests/${seg(id)}`);
  }

  messages(id: number, messages: ChatMessageDto[]): Observable<AssistantReplyDto> {
    return this.http.post<AssistantReplyDto>(`${API}/help-requests/${seg(id)}/messages`, { messages });
  }

  close(id: number): Observable<HelpRequestDto> {
    return this.http.post<HelpRequestDto>(`${API}/help-requests/${seg(id)}/close`, {});
  }

  /**
   * POST /help-requests/{id}/messages/stream — the reply one sentence per NDJSON line, so it can be read
   * aloud from the first sentence. fetch (not HttpClient) to read the body as it arrives.
   */
  async stream(id: number, messages: ChatMessageDto[], onEvent: (e: AssistantStreamEvent) => void): Promise<void> {
    const personaId = this.session.personaId();
    const res = await fetch(`${API}/help-requests/${seg(id)}/messages/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(personaId ? { 'X-Persona': personaId } : {}) },
      body: JSON.stringify({ messages }),
    });
    if (!res.ok || !res.body) throw new HelpStreamError(res.status);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      for (let i = buffer.indexOf('\n'); i >= 0; i = buffer.indexOf('\n')) {
        const line = buffer.slice(0, i).trim();
        buffer = buffer.slice(i + 1);
        if (line) onEvent(JSON.parse(line) as AssistantStreamEvent);
      }
    }
    if (buffer.trim()) onEvent(JSON.parse(buffer) as AssistantStreamEvent);
  }
}
