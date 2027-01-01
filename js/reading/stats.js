import { addDays } from '../core/dates.js';
import { id, int, day, str, stamps, ValidationError } from '../books/model.js';

export function cleanSession(r) {
  const s = {
    id: id(r.id), bookId: id(r.bookId, 'bookId'), date: day(r.date, 'date', true),
    pages: int(r.pages, 'pages', 0, 100000), minutes: int(r.minutes, 'minutes', 0, 1440),
    note: str(r.note, 'note', 2000), cycle: int(r.cycle, 'cycle', 1, 1000, 1), ...stamps(r),
  };
  if (!s.pages && !s.minutes) throw new ValidationError('pages', 'empty');
  return s;
}

/** Progress is always derived from sessions, so editing history can never leave it stale. */
export function progress(book, sessions) {
  const read = sessions.filter(s => s.bookId === book.id && s.cycle === book.cycle).reduce((a, s) => a + s.pages, book.basePage);
  if (book.status === 'completed') return { page: book.pageCount || read, percent: 100 };
  const page = book.pageCount ? Math.min(read, book.pageCount) : read;
  return { page, percent: book.pageCount ? Math.floor((page / book.pageCount) * 100) : 0 };
}

export function byDay(sessions) {
  const m = new Map();
  for (const s of sessions) {
    const d = m.get(s.date) ?? { pages: 0, minutes: 0, count: 0 };
    d.pages += s.pages; d.minutes += s.minutes; d.count++;
    m.set(s.date, d);
  }
  return m;
}

/** A streak stays alive until a whole day passes without reading. */
export function streaks(sessions, now) {
  const days = new Set(sessions.map(s => s.date));
  let current = 0, d = days.has(now) ? now : addDays(now, -1);
  while (days.has(d)) { current++; d = addDays(d, -1); }
  let longest = 0, run = 0, last = null;
  for (const x of [...days].sort()) {
    run = last && addDays(last, 1) === x ? run + 1 : 1;
    longest = Math.max(longest, run); last = x;
  }
  return { current, longest };
}

export const totals = (sessions, from, to) => {
  const hit = sessions.filter(s => s.date >= from && s.date <= to);
  return { pages: hit.reduce((a, s) => a + s.pages, 0), minutes: hit.reduce((a, s) => a + s.minutes, 0), days: new Set(hit.map(s => s.date)).size };
};
