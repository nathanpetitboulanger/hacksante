import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API } from './http';
import { TeamInsightsDto } from './models';

/** "L'équipe": establishment insights for the referent persona (403 for the others). */
@Injectable({ providedIn: 'root' })
export class TeamApi {
  private readonly http = inject(HttpClient);

  /** GET /team/insights */
  insights(): Observable<TeamInsightsDto> {
    return this.http.get<TeamInsightsDto>(`${API}/team/insights`);
  }
}
