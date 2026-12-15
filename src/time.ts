// Alpha runs in a single timezone (Asia/Taipei, UTC+8, no DST).
const TPE_OFFSET_MS = 8 * 3600e3;

/** YYYY-MM-DD in Taipei for the given instant. */
export function taipeiDate(at: Date = new Date()): string {
  return new Date(at.getTime() + TPE_OFFSET_MS).toISOString().slice(0, 10);
}

/** Days between two YYYY-MM-DD strings (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400e3);
}

/** True for a real calendar date in YYYY-MM-DD form. */
export function isDate(s: string): boolean {
  const d = new Date(s);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
