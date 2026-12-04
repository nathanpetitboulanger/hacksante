import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API } from './http';
import { HealthDto, SettingsDto } from './models';

/** Réglages: the persona's settings and the demo reset. */
@Injectable({ providedIn: 'root' })
export class SettingsApi {
  private readonly http = inject(HttpClient);

  /** PUT /me/settings */
  update(settings: SettingsDto): Observable<SettingsDto> {
    return this.http.put<SettingsDto>(`${API}/me/settings`, settings);
  }

  /** POST /demo/reset (P1): recreates and reseeds the database; returns the new counts. */
  resetDemo(): Observable<HealthDto> {
    return this.http.post<HealthDto>(`${API}/demo/reset`, {});
  }
}
