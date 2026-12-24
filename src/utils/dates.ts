/** Returns YYYY-MM-DD, or undefined for dates that do not exist (e.g. 31.02). */
export function toIsoDate(y: string, m: string, d: string): string | undefined {
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (Number.isNaN(date.getTime())) return undefined;
  const iso = `${y}-${m}-${d}`;
  return date.toISOString().slice(0, 10) === iso ? iso : undefined;
}

export function hasRealTime(h: string, min: string, s: string): boolean {
  return Number(h) < 24 && Number(min) < 60 && Number(s) < 60;
}
