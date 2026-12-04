import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API, seg } from './http';
import { MemoryNoteCreateDto, MemoryNoteDto } from './models';

/** Mémoire: "Ce que Relais retient". */
@Injectable({ providedIn: 'root' })
export class MemoryApi {
  private readonly http = inject(HttpClient);

  /** GET /children/{id}/memory */
  list(childId: string): Observable<MemoryNoteDto[]> {
    return this.http.get<MemoryNoteDto[]>(`${API}/children/${seg(childId)}/memory`);
  }

  /** POST /children/{id}/memory */
  add(childId: string, note: MemoryNoteCreateDto): Observable<MemoryNoteDto> {
    return this.http.post<MemoryNoteDto>(`${API}/children/${seg(childId)}/memory`, note);
  }

  /** DELETE /children/{id}/memory/{noteId} */
  remove(childId: string, noteId: number): Observable<void> {
    return this.http.delete<void>(`${API}/children/${seg(childId)}/memory/${seg(noteId)}`);
  }
}
