import { isDay, today } from '../core/dates.js';
import { normalize, toAsciiDigits } from '../core/text.js';

export const STATUSES = ['want', 'reading', 'completed', 'onhold', 'abandoned', 'rereading'];

export class ValidationError extends Error {
  constructor(field, code) { super(`${field}: ${code}`); this.field = field; this.code = code; }
}
const fail = (f, c) => { throw new ValidationError(f, c); };
export const str = (v, f, max = 500, required = false) => {
  if (v == null) v = '';
  if (typeof v !== 'string') fail(f, 'type');
  v = v.trim();
  if (required && !v) fail(f, 'required');
  if (v.length > max) fail(f, 'long');
  return v;
};
export const int = (v, f, min, max, dflt = 0) => {
  if (v === '' || v == null) return dflt;
  const n = Number(toAsciiDigits(v));
  if (!Number.isInteger(n) || n < min || n > max) fail(f, 'range');
  return n;
};
export const day = (v, f, required = false) => {
  if (!v) return required ? fail(f, 'required') : '';
  return isDay(v) ? v : fail(f, 'date');
};
export const id = (v, f = 'id') => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : fail(f, 'type'));
export const list = (v, f, fn, max = 100) => {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > max) fail(f, 'type');
  return v.map(x => fn(x, f));
};
export const stamps = r => ({
  createdAt: int(r.createdAt, 'createdAt', 0, 9e15, Date.now()),
  updatedAt: int(r.updatedAt, 'updatedAt', 0, 9e15, Date.now()),
  rev: int(r.rev, 'rev', 0, 1e9, 0),
});

export const cleanIsbn = s => toAsciiDigits(s ?? '').replace(/[\s-]/g, '').toUpperCase();
export function validIsbn(s) {
  const x = cleanIsbn(s);
  if (/^\d{9}[\dX]$/.test(x)) return [...x].reduce((a, c, i) => a + (c === 'X' ? 10 : +c) * (10 - i), 0) % 11 === 0;
  if (/^\d{13}$/.test(x)) return [...x].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0) % 10 === 0;
  return false;
}

export function cleanBook(r) {
  const cover = str(r.cover, 'cover', 2e6);
  if (cover && !/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(cover)) fail('cover', 'type');
  const status = STATUSES.includes(r.status) ? r.status : fail('status', 'type');
  const pageCount = int(r.pageCount, 'pageCount', 0, 100000);
  const startDate = day(r.startDate, 'startDate'), finishDate = day(r.finishDate, 'finishDate');
  if (startDate && finishDate && finishDate < startDate) fail('finishDate', 'order');
  return {
    id: id(r.id), title: str(r.title, 'title', 300, true), author: str(r.author, 'author', 300),
    cover, description: str(r.description, 'description', 10000), genre: str(r.genre, 'genre', 100),
    categories: list(r.categories, 'categories', (x, f) => str(x, f, 100)),
    isbn: str(r.isbn, 'isbn', 32), publisher: str(r.publisher, 'publisher', 200),
    year: int(r.year, 'year', -3000, 2200, null), language: str(r.language, 'language', 50),
    pageCount, basePage: Math.min(int(r.basePage, 'basePage', 0, 100000), pageCount || 100000),
    rating: int(r.rating, 'rating', 0, 5), status, startDate, finishDate,
    cycle: int(r.cycle, 'cycle', 1, 1000, 1),
    pastFinishes: list(r.pastFinishes, 'pastFinishes', (x, f) => day(x, f, true), 1000),
    tags: list(r.tags, 'tags', (x, f) => str(x, f, 100)), comments: str(r.comments, 'comments', 10000),
    shelfIds: list(r.shelfIds, 'shelfIds', id), archived: r.archived === true, ...stamps(r),
  };
}

/** Applies the date and read-through rules when a book moves between statuses. */
export function applyStatus(prev, next, now = today()) {
  const b = { ...next };
  const was = prev?.status;
  if (b.status === 'rereading' && was === 'completed') {
    if (prev.finishDate) b.pastFinishes = [...(prev.pastFinishes ?? []), prev.finishDate];
    Object.assign(b, { cycle: (prev.cycle ?? 1) + 1, basePage: 0, startDate: now, finishDate: '' });
  }
  if ((b.status === 'reading' || b.status === 'rereading') && !b.startDate) b.startDate = now;
  if (b.status === 'completed') { if (!b.finishDate) b.finishDate = b.startDate > now ? b.startDate : now; }
  else b.finishDate = '';
  return b;
}
export const finishes = b => [...(b.pastFinishes ?? []), ...(b.status === 'completed' && b.finishDate ? [b.finishDate] : [])];

export function findDuplicate(book, books) {
  const isbn = cleanIsbn(book.isbn), key = normalize(book.title) + '|' + normalize(book.author);
  return books.find(o => o.id !== book.id && ((isbn && cleanIsbn(o.isbn) === isbn) || normalize(o.title) + '|' + normalize(o.author) === key));
}
