import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API, seg, toParams } from './http';
import { FeedbackCreateDto, FeedbackDto, FeedbackResultDto } from './models';

/** Retour du soir: the family's evening feedback. */
@Injectable({ providedIn: 'root' })
export class FeedbackApi {
  private readonly http = inject(HttpClient);

  /** GET /children/{id}/feedbacks?take= */
  list(childId: string, take?: number): Observable<FeedbackDto[]> {
    return this.http.get<FeedbackDto[]>(`${API}/children/${seg(childId)}/feedbacks`, {
      params: toParams({ take }),
    });
  }

  /** POST /children/{id}/feedbacks */
  create(childId: string, feedback: FeedbackCreateDto): Observable<FeedbackResultDto> {
    return this.http.post<FeedbackResultDto>(`${API}/children/${seg(childId)}/feedbacks`, feedback);
  }
}
