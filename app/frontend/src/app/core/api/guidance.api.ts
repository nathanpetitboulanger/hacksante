import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API, seg, toParams } from './http';
import { AgeBand, GuidanceDto, GuidanceLevel, GuidanceQuery, ObservationCreateRequest } from './models';

/** Ça monte: ranked turnkey actions (Plan A / Plan B) and logged observations. */
@Injectable({ providedIn: 'root' })
export class GuidanceApi {
  private readonly http = inject(HttpClient);

  /** GET /children/{id}/guidance?level=1|2|3&signs=PRE_..,PRE_..&placeId= */
  forChild(childId: string, query: GuidanceQuery): Observable<GuidanceDto> {
    return this.http.get<GuidanceDto>(`${API}/children/${seg(childId)}/guidance`, {
      params: toParams(query),
    });
  }

  /** GET /guidance/generic?ageBand=6-10|11-14|15-18&level= — "Un enfant que je ne connais pas". */
  generic(ageBand: AgeBand, level: GuidanceLevel): Observable<GuidanceDto> {
    return this.http.get<GuidanceDto>(`${API}/guidance/generic`, { params: toParams({ ageBand, level }) });
  }

  /** POST /children/{id}/observations — "Ça aide" / "Pas d'effet" (204). */
  observe(childId: string, observation: ObservationCreateRequest): Observable<void> {
    return this.http.post<void>(`${API}/children/${seg(childId)}/observations`, observation);
  }
}
