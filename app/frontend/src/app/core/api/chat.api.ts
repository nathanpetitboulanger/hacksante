import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API, seg } from './http';

export interface ChatMessageDto {
  role: 'user' | 'assistant';
  text: string;
}

export interface AssistantReplyDto {
  reply: string;
  mode: 'ai' | 'scripted' | 'safety';
}

/** Chatbot interne (ChatController). Nothing is stored server-side: the page sends the whole conversation. */
@Injectable({ providedIn: 'root' })
export class ChatApi {
  private readonly http = inject(HttpClient);

  /** POST /children/{id}/chat */
  chat(childId: string, messages: ChatMessageDto[]): Observable<AssistantReplyDto> {
    return this.http.post<AssistantReplyDto>(`${API}/children/${seg(childId)}/chat`, { messages });
  }

  /** POST /children/{id}/chat/prime — warms the local model when the panel opens (202, no body). */
  prime(childId: string): Observable<unknown> {
    return this.http.post(`${API}/children/${seg(childId)}/chat/prime`, {});
  }
}
