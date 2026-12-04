import { HttpParams } from '@angular/common/http';

/** Prefix of every backend route (proxied to the ASP.NET Core API in dev, same origin in prod). */
export const API = '/api';

/** Encodes a path segment. */
export const seg = (value: string | number): string => encodeURIComponent(String(value));

type ParamValue = string | number | boolean | readonly (string | number)[] | null | undefined;

/** Builds HttpParams, skipping null/undefined/empty values; arrays are comma-joined. */
export function toParams(query: object | undefined): HttpParams {
  let params = new HttpParams();
  if (!query) return params;
  for (const [key, raw] of Object.entries(query) as [string, ParamValue][]) {
    if (raw === null || raw === undefined || raw === '') continue;
    const value = Array.isArray(raw) ? raw.join(',') : String(raw);
    if (value === '') continue;
    params = params.set(key, value);
  }
  return params;
}
