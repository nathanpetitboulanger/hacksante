import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API, seg } from './http';
import { MapDto, ZoneCreateDto, ZoneDto } from './models';

/** Carte: site plan ("Au DITEP") and geographic zones ("Nos lieux"). */
@Injectable({ providedIn: 'root' })
export class MapApi {
  private readonly http = inject(HttpClient);

  /** GET /children/{id}/map */
  map(childId: string): Observable<MapDto> {
    return this.http.get<MapDto>(`${API}/children/${seg(childId)}/map`);
  }

  /** POST /children/{id}/zones */
  addZone(childId: string, zone: ZoneCreateDto): Observable<ZoneDto> {
    return this.http.post<ZoneDto>(`${API}/children/${seg(childId)}/zones`, zone);
  }

  /** DELETE /zones/{id} (user zones only) */
  deleteZone(zoneId: number): Observable<void> {
    return this.http.delete<void>(`${API}/zones/${seg(zoneId)}`);
  }
}
