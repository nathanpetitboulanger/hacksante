import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  ChildProfileDto, ChildProfileCreateDto, ChildProfileDetailDto,
  IncidentDto, IncidentCreateDto,
  SupportInstructionDto, SupportInstructionCreateDto,
  ObservationDto, ObservationCreateDto,
  BehaviourTypeDto, InterventionDto, OutcomeDto,
  RankedBehaviourDto, RankedInterventionDto
} from './legacy.models';

/**
 * Colleague's original typed API service (CareBridge CRUD routes), kept for the
 * "Formé·e" editing screens (P1). New features use the per-feature *.api.ts services.
 * Base URL is /api (proxied to http://localhost:5000 via proxy.conf.js in dev,
 * or same-origin in production behind IIS/Nginx).
 *
 * All CRUD methods are wrappers around the matching controller endpoints.
 */
@Injectable({ providedIn: 'root' })
export class LegacyApi {
  private http = inject(HttpClient);
  private readonly baseUrl = '/api';

  // ---------------------------------------------------------------
  // CHILD PROFILES
  // ---------------------------------------------------------------
  getChildProfiles(): Observable<ChildProfileDto[]> {
    return this.http.get<ChildProfileDto[]>(`${this.baseUrl}/childprofiles`);
  }

  getChildProfile(childId: string): Observable<ChildProfileDto> {
    return this.http.get<ChildProfileDto>(`${this.baseUrl}/childprofiles/${encodeURIComponent(childId)}`);
  }

  getChildProfileDetail(childId: string): Observable<ChildProfileDetailDto> {
    return this.http.get<ChildProfileDetailDto>(`${this.baseUrl}/childprofiles/${encodeURIComponent(childId)}/detail`);
  }

  createChildProfile(dto: ChildProfileCreateDto): Observable<ChildProfileDto> {
    return this.http.post<ChildProfileDto>(`${this.baseUrl}/childprofiles`, dto);
  }

  updateChildProfile(childId: string, dto: ChildProfileCreateDto): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/childprofiles/${encodeURIComponent(childId)}`, dto);
  }

  deleteChildProfile(childId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/childprofiles/${encodeURIComponent(childId)}`);
  }

  // ---------------------------------------------------------------
  // INCIDENTS
  // ---------------------------------------------------------------
  getIncidents(childId?: string, severity?: string): Observable<IncidentDto[]> {
    let params = new HttpParams();
    if (childId) params = params.set('childId', childId);
    if (severity && severity !== 'ALL') params = params.set('severity', severity);
    return this.http.get<IncidentDto[]>(`${this.baseUrl}/incidents`, { params });
  }

  getIncident(id: number): Observable<IncidentDto> {
    return this.http.get<IncidentDto>(`${this.baseUrl}/incidents/${id}`);
  }

  createIncident(dto: IncidentCreateDto): Observable<IncidentDto> {
    return this.http.post<IncidentDto>(`${this.baseUrl}/incidents`, dto);
  }

  updateIncident(id: number, dto: IncidentCreateDto): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/incidents/${id}`, dto);
  }

  deleteIncident(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/incidents/${id}`);
  }

  // ---------------------------------------------------------------
  // SUPPORT INSTRUCTIONS (DOs & DON'Ts)
  // ---------------------------------------------------------------
  getInstructions(childId?: string, type?: 'DO' | 'DONT'): Observable<SupportInstructionDto[]> {
    let params = new HttpParams();
    if (childId) params = params.set('childId', childId);
    if (type) params = params.set('type', type);
    return this.http.get<SupportInstructionDto[]>(`${this.baseUrl}/supportinstructions`, { params });
  }

  getInstruction(id: number): Observable<SupportInstructionDto> {
    return this.http.get<SupportInstructionDto>(`${this.baseUrl}/supportinstructions/${id}`);
  }

  createInstruction(dto: SupportInstructionCreateDto): Observable<SupportInstructionDto> {
    return this.http.post<SupportInstructionDto>(`${this.baseUrl}/supportinstructions`, dto);
  }

  updateInstruction(id: number, dto: SupportInstructionCreateDto): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/supportinstructions/${id}`, dto);
  }

  deleteInstruction(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/supportinstructions/${id}`);
  }

  // ---------------------------------------------------------------
  // OBSERVATIONS
  // ---------------------------------------------------------------
  getObservations(childId?: string): Observable<ObservationDto[]> {
    let params = new HttpParams();
    if (childId) params = params.set('childId', childId);
    return this.http.get<ObservationDto[]>(`${this.baseUrl}/observations`, { params });
  }

  getObservation(id: number): Observable<ObservationDto> {
    return this.http.get<ObservationDto>(`${this.baseUrl}/observations/${id}`);
  }

  createObservation(dto: ObservationCreateDto): Observable<ObservationDto> {
    return this.http.post<ObservationDto>(`${this.baseUrl}/observations`, dto);
  }

  deleteObservation(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/observations/${id}`);
  }

  // ---------------------------------------------------------------
  // CATALOGUES
  // ---------------------------------------------------------------
  getBehaviourTypes(): Observable<BehaviourTypeDto[]> {
    return this.http.get<BehaviourTypeDto[]>(`${this.baseUrl}/catalogues/behaviour-types`);
  }

  getInterventions(): Observable<InterventionDto[]> {
    return this.http.get<InterventionDto[]>(`${this.baseUrl}/catalogues/interventions`);
  }

  getOutcomes(): Observable<OutcomeDto[]> {
    return this.http.get<OutcomeDto[]>(`${this.baseUrl}/catalogues/outcomes`);
  }

  // ---------------------------------------------------------------
  // ANALYTICS
  // ---------------------------------------------------------------
  getRankedBehaviours(childId: string): Observable<RankedBehaviourDto[]> {
    return this.http.get<RankedBehaviourDto[]>(`${this.baseUrl}/analytics/ranked-behaviours/${encodeURIComponent(childId)}`);
  }

  getRankedInterventions(childId: string): Observable<RankedInterventionDto[]> {
    return this.http.get<RankedInterventionDto[]>(`${this.baseUrl}/analytics/ranked-interventions/${encodeURIComponent(childId)}`);
  }
}
