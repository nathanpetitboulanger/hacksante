import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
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

/** « Je veux de l’aide » (HelpController): the request, its status and the assistant conversation. */
@Injectable({ providedIn: 'root' })
export class HelpApi {
  private readonly http = inject(HttpClient);

  /** POST /children/{id}/help-requests — notifies everyone who can see the child. */
  create(childId: string): Observable<HelpRequestCreatedDto> {
    return this.http.post<HelpRequestCreatedDto>(`${API}/children/${seg(childId)}/help-requests`, {});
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
}
