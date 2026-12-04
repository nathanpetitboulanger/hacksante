import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API, seg, toParams } from './http';
import {
  BriefDto,
  CalendarDto,
  ChildProfileDto,
  ChildSummaryDto,
  ContactDto,
  DayDto,
  EpisodeDto,
  EpisodeQuery,
  EpisodeSource,
  InsightsDto,
  IsoDate,
} from './models';

/** Understanding a child: list, profile, brief, day, insights, episodes, calendar, circle. */
@Injectable({ providedIn: 'root' })
export class ChildrenApi {
  private readonly http = inject(HttpClient);

  /** GET /children */
  list(): Observable<ChildSummaryDto[]> {
    return this.http.get<ChildSummaryDto[]>(`${API}/children`);
  }

  /** GET /children/{id} (audience-filtered) */
  profile(childId: string): Observable<ChildProfileDto> {
    return this.http.get<ChildProfileDto>(`${API}/children/${seg(childId)}`);
  }

  /** GET /children/{id}/brief — "Les 5 choses à savoir". */
  brief(childId: string): Observable<BriefDto> {
    return this.http.get<BriefDto>(`${API}/children/${seg(childId)}/brief`);
  }

  /** GET /children/{id}/day?date= — "Sa journée". Without date, the backend uses the demo today. */
  day(childId: string, date?: IsoDate): Observable<DayDto> {
    return this.http.get<DayDto>(`${API}/children/${seg(childId)}/day`, { params: toParams({ date }) });
  }

  /** GET /children/{id}/insights?source= */
  insights(childId: string, source?: EpisodeSource): Observable<InsightsDto> {
    return this.http.get<InsightsDto>(`${API}/children/${seg(childId)}/insights`, {
      params: toParams({ source }),
    });
  }

  /** GET /children/{id}/episodes?from=&to=&placeId=&slot=&source=&take= */
  episodes(childId: string, query?: EpisodeQuery): Observable<EpisodeDto[]> {
    return this.http.get<EpisodeDto[]>(`${API}/children/${seg(childId)}/episodes`, {
      params: toParams(query),
    });
  }

  /** GET /children/{id}/calendar?month=YYYY-MM */
  calendar(childId: string, month: string): Observable<CalendarDto> {
    return this.http.get<CalendarDto>(`${API}/children/${seg(childId)}/calendar`, {
      params: toParams({ month }),
    });
  }

  /** GET /children/{id}/circle — who to call. */
  circle(childId: string): Observable<ContactDto[]> {
    return this.http.get<ContactDto[]>(`${API}/children/${seg(childId)}/circle`);
  }

  /** PUT /children/{id}/circle */
  updateCircle(childId: string, contacts: ContactDto[]): Observable<ContactDto[]> {
    return this.http.put<ContactDto[]>(`${API}/children/${seg(childId)}/circle`, contacts);
  }
}
