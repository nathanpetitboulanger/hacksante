import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API, seg } from './http';
import {
  CrisisAckDto,
  CrisisAnalysisDto,
  CrisisEscalationDto,
  CrisisSessionCreateDto,
  CrisisSessionDto,
  ContactDto,
  EpisodeDraftDto,
  EpisodeDto,
} from './models';

/** Veille: the mocked on-device crisis detector session, its journal, and the circle (CrisisController). */
@Injectable({ providedIn: 'root' })
export class CrisisApi {
  private readonly http = inject(HttpClient);

  /** POST /children/{id}/crisis-sessions */
  start(childId: string, body: CrisisSessionCreateDto): Observable<CrisisSessionDto> {
    return this.http.post<CrisisSessionDto>(`${API}/children/${seg(childId)}/crisis-sessions`, body);
  }

  /** POST /crisis-sessions/{id}/ack — the adult says "Je gère". */
  ack(sessionId: number): Observable<CrisisAckDto> {
    return this.http.post<CrisisAckDto>(`${API}/crisis-sessions/${seg(sessionId)}/ack`, {});
  }

  /** POST /crisis-sessions/{id}/escalate — no feedback after the delay: ring the first circle contact (mock). */
  escalate(sessionId: number): Observable<CrisisEscalationDto> {
    return this.http.post<CrisisEscalationDto>(`${API}/crisis-sessions/${seg(sessionId)}/escalate`, {});
  }

  /** POST /crisis-sessions/{id}/end — "C'est redescendu": transcript, summary, journal draft. */
  end(sessionId: number): Observable<CrisisAnalysisDto> {
    return this.http.post<CrisisAnalysisDto>(`${API}/crisis-sessions/${seg(sessionId)}/end`, {});
  }

  /** POST /crisis-sessions/{id}/journal — human-validated draft becomes an episode (Source = APP). */
  saveJournal(sessionId: number, draft: EpisodeDraftDto): Observable<EpisodeDto> {
    return this.http.post<EpisodeDto>(`${API}/crisis-sessions/${seg(sessionId)}/journal`, draft);
  }

  /** GET /children/{id}/circle — who to call, in order. */
  circle(childId: string): Observable<ContactDto[]> {
    return this.http.get<ContactDto[]>(`${API}/children/${seg(childId)}/circle`);
  }

  /** PUT /children/{id}/circle — replaces the whole circle; returns it as saved. */
  updateCircle(childId: string, contacts: ContactDto[]): Observable<ContactDto[]> {
    return this.http.put<ContactDto[]>(`${API}/children/${seg(childId)}/circle`, contacts);
  }
}
