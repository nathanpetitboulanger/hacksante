import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { map } from 'rxjs';
import { typo } from './fr';

/**
 * French typography on every /api JSON response (SPEC §7.7): the Excel, the vocabulary and
 * the generated texts use straight apostrophes and plain spaces before ? ! : ; and inside « ».
 * Normalising here once means every screen shows "d’abord", "répondre ?" and "« … »"
 * without each template remembering to call `typo()`. Codes and ids never contain these.
 */
export const typographyInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) return next(req);
  return next(req).pipe(
    map((event) => (event instanceof HttpResponse && event.body ? event.clone({ body: fix(event.body) }) : event)),
  );
};

function fix(value: unknown): unknown {
  if (typeof value === 'string') return /['?!:;«»]/.test(value) ? typo(value) : value;
  if (Array.isArray(value)) return value.map(fix);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = fix(v);
    return out;
  }
  return value;
}
