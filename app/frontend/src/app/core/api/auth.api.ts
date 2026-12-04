import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API } from './http';
import { DemoLoginRequest, PersonaDto, SessionDto } from './models';

/** One-tap demo personas (no password). */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  /** GET /personas */
  personas(): Observable<PersonaDto[]> {
    return this.http.get<PersonaDto[]>(`${API}/personas`);
  }

  /** POST /auth/demo-login */
  demoLogin(personaId: string): Observable<SessionDto> {
    const body: DemoLoginRequest = { personaId };
    return this.http.post<SessionDto>(`${API}/auth/demo-login`, body);
  }
}
