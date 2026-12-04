import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API } from './http';
import { HealthDto, MetaDto } from './models';

/** Bootstrap: health and reference data (slots, places, units, codes, forum topics). */
@Injectable({ providedIn: 'root' })
export class MetaApi {
  private readonly http = inject(HttpClient);

  /** GET /health */
  health(): Observable<HealthDto> {
    return this.http.get<HealthDto>(`${API}/health`);
  }

  /** GET /meta */
  meta(): Observable<MetaDto> {
    return this.http.get<MetaDto>(`${API}/meta`);
  }
}
