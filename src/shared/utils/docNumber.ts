import { isProblemDetailsError } from '@/shared/api/problem-details';

/**
 * Automatic document numbers. The AENIX API has no server-side numbering for these documents yet
 * (the request DTOs require the number — API-ISS-019), so the client assigns one when the document is
 * saved: PREFIX-YYMMDD-HHMMSS, e.g. SO-261209-143025. Users never type it. If the server reports the
 * number as taken, the caller retries with a suffix (-2, -3 …).
 */
const p2 = (n: number) => String(n).padStart(2, '0');

export function autoNumber(prefix: string, attempt = 0, now = new Date()) {
  const base = `${prefix}-${String(now.getFullYear()).slice(2)}${p2(now.getMonth() + 1)}${p2(now.getDate())}-${p2(now.getHours())}${p2(now.getMinutes())}${p2(now.getSeconds())}`;
  return attempt ? `${base}-${attempt + 1}` : base;
}

/** True when the server rejected the request because the number is already used. */
export function isDuplicateNumber(e: unknown) {
  if (!isProblemDetailsError(e)) return false;
  if (e.status === 409 && !/concurrency/i.test(`${e.problem.title ?? ''} ${e.problem.detail ?? ''}`))
    return true;
  return /already exists|already in use|duplicate|unique/i.test(
    `${e.problem.title ?? ''} ${e.problem.detail ?? ''} ${e.message}`,
  );
}

/** Text shown where the number would otherwise be typed. */
export const AUTO_NUMBER_HINT = 'Assigned automatically when you save.';
