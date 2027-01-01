// Calendar days are local "YYYY-MM-DD" strings; arithmetic is done in UTC so DST never shifts a day.
const pad = n => String(n).padStart(2, '0');
export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toUTC = s => new Date(s + 'T00:00:00Z');
export const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(toUTC(s)) && toUTC(s).toISOString().startsWith(s);
export const addDays = (s, n) => new Date(toUTC(s).getTime() + n * 864e5).toISOString().slice(0, 10);
export const weekStartOf = (s, first = 1) => addDays(s, -((toUTC(s).getUTCDay() - first + 7) % 7));
export function periodRange(period, ref, first = 1) {
  const y = ref.slice(0, 4), m = ref.slice(0, 7);
  if (period === 'day') return [ref, ref];
  if (period === 'week') { const s = weekStartOf(ref, first); return [s, addDays(s, 6)]; }
  if (period === 'month') return [`${m}-01`, new Date(Date.UTC(+y, +m.slice(5), 0)).toISOString().slice(0, 10)];
  return [`${y}-01-01`, `${y}-12-31`];
}
