import { openDB, transaction, wrap, STORES } from './db.js';
import { cleanBook } from '../books/model.js';
import { cleanSession } from '../reading/stats.js';
import { cleanGoal } from '../goals/progress.js';
import { cleanEntry } from '../journal/model.js';
import { cleanShelf } from '../shelves/model.js';

export const CLEANERS = { books: cleanBook, shelves: cleanShelf, sessions: cleanSession, entries: cleanEntry, goals: cleanGoal };
export const newId = () => crypto.randomUUID();

export class ConflictError extends Error { constructor() { super('conflict'); this.code = 'conflict'; } }

let db;
export async function connect(name) { db = await openDB(name); return db; }

export async function loadAll() {
  return transaction(db, STORES, 'readonly', async s => {
    const rows = await Promise.all(STORES.map(n => wrap(s(n).getAll())));
    return Object.fromEntries(STORES.map((n, i) => [n, rows[i]]));
  });
}

/** Insert or update. Rejects if the stored revision moved on (e.g. edited in another tab). */
async function putChecked(store, record) {
  const old = await wrap(store.get(record.id));
  if (old && old.rev !== record.rev) throw new ConflictError();
  if (!old && record.rev) throw new ConflictError();
  const next = { ...record, rev: (old?.rev ?? 0) + 1, updatedAt: Date.now() };
  await wrap(store.put(next));
  return next;
}

export async function save(name, record) {
  const clean = CLEANERS[name](record);
  return transaction(db, [name, 'meta'], 'readwrite', async s => {
    const saved = await putChecked(s(name), clean);
    await wrap(s('meta').put({ key: 'lastChange', value: Date.now() }));
    return saved;
  });
}

/** Saves a session and, in the same transaction, any status change it causes on the book. */
export async function saveSession(session, book) {
  const s1 = cleanSession(session), b1 = book && cleanBook(book);
  return transaction(db, ['sessions', 'books', 'meta'], 'readwrite', async s => {
    if (b1) await putChecked(s('books'), b1);
    await putChecked(s('sessions'), s1);
    await wrap(s('meta').put({ key: 'lastChange', value: Date.now() }));
  });
}

const eachByIndex = async (store, index, key, fn) => {
  for (const row of await wrap(store.index(index).getAll(key))) await fn(row);
};

/** Deleting a book removes its sessions but keeps its notes and quotes as independent entries. */
export async function remove(name, key) {
  return transaction(db, [...STORES, 'meta'], 'readwrite', async s => {
    if (name === 'books') {
      await eachByIndex(s('sessions'), 'bookId', key, r => wrap(s('sessions').delete(r.id)));
      await eachByIndex(s('entries'), 'bookId', key, r => wrap(s('entries').put({ ...r, bookId: '', rev: r.rev + 1 })));
    }
    if (name === 'shelves') await eachByIndex(s('books'), 'shelfIds', key, r => wrap(s('books').put({ ...r, shelfIds: r.shelfIds.filter(x => x !== key), rev: r.rev + 1 })));
    await wrap(s(name).delete(key));
    await wrap(s('meta').put({ key: 'lastChange', value: Date.now() }));
  });
}

export const getMeta = key => transaction(db, ['meta'], 'readonly', async s => (await wrap(s('meta').get(key)))?.value);
export const setMeta = (key, value) => transaction(db, ['meta'], 'readwrite', s => wrap(s('meta').put({ key, value })).then(() => {}));

/**
 * Applies a validated backup atomically. A snapshot of the current data is written in the same
 * transaction, so a restore can always be undone.
 * merge: only adds records whose id is new. replace: makes the library equal to the backup.
 */
export async function importData(data, mode) {
  return transaction(db, [...STORES, 'meta'], 'readwrite', async s => {
    const before = {};
    for (const n of STORES) before[n] = await wrap(s(n).getAll());
    await wrap(s('meta').put({ key: 'snapshot', value: { at: Date.now(), data: before } }));
    const report = { added: 0, skipped: 0 };
    for (const n of STORES) {
      if (mode === 'replace') await wrap(s(n).clear());
      const have = new Set(mode === 'merge' ? before[n].map(r => r.id) : []);
      for (const r of data[n]) {
        if (have.has(r.id)) { report.skipped++; continue; }
        await wrap(s(n).add(r)); report.added++;
      }
    }
    await wrap(s('meta').put({ key: 'lastChange', value: Date.now() }));
    return report;
  });
}

/** Finds broken links; with repair=true fixes them, quarantining (never discarding) orphan sessions. */
export async function integrity(repair = false) {
  return transaction(db, [...STORES, 'meta'], repair ? 'readwrite' : 'readonly', async s => {
    const all = {};
    for (const n of STORES) all[n] = await wrap(s(n).getAll());
    const books = new Set(all.books.map(b => b.id)), shelves = new Set(all.shelves.map(x => x.id));
    const orphans = all.sessions.filter(x => !books.has(x.bookId));
    const entries = all.entries.filter(x => x.bookId && !books.has(x.bookId));
    const links = all.books.filter(b => b.shelfIds.some(i => !shelves.has(i)));
    let invalid = 0;
    for (const n of STORES) for (const r of all[n]) { try { CLEANERS[n](r); } catch { invalid++; } }
    if (repair) {
      if (orphans.length) {
        const q = (await wrap(s('meta').get('quarantine')))?.value ?? [];
        await wrap(s('meta').put({ key: 'quarantine', value: [...q, ...orphans] }));
        for (const x of orphans) await wrap(s('sessions').delete(x.id));
      }
      for (const x of entries) await wrap(s('entries').put({ ...x, bookId: '' }));
      for (const b of links) await wrap(s('books').put({ ...b, shelfIds: b.shelfIds.filter(i => shelves.has(i)) }));
    }
    return { fixable: orphans.length + entries.length + links.length, invalid };
  });
}
