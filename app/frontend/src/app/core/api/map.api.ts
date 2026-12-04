import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API, seg } from './http';
import { MapDto, ZoneCreateDto, ZoneDto, ZoneProposalDto } from './models';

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

  /**
   * GET /children/{id}/zones/proposal?lat=&lng= — a difficult place to propose around that point
   * (without a point: around the latest located app episode). Null when there is nothing to propose (204).
   */
  proposal(childId: string, at?: { lat: number; lng: number }): Observable<ZoneProposalDto | null> {
    const params: Record<string, number> = at ? { lat: at.lat, lng: at.lng } : {};
    return this.http.get<ZoneProposalDto | null>(`${API}/children/${seg(childId)}/zones/proposal`, { params });
  }

  /** DELETE /zones/{id} (user and auto zones) */
  deleteZone(zoneId: number): Observable<void> {
    return this.http.delete<void>(`${API}/zones/${seg(zoneId)}`);
  }
}
