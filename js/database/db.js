export const DB_NAME = 'hearth-library';
export const STORES = ['books', 'shelves', 'sessions', 'entries', 'goals'];

/** Append-only. Never edit a shipped migration; add the next one. Index N runs when upgrading past version N. */
export const MIGRATIONS = [
  db => {
    const make = (name, indexes = [], keyPath = 'id') => {
      const s = db.createObjectStore(name, { keyPath });
      indexes.forEach(([n, multiEntry]) => s.createIndex(n, n, { multiEntry: !!multiEntry }));
    };
    make('books', [['status'], ['updatedAt'], ['isbn'], ['shelfIds', true], ['tags', true]]);
    make('shelves', [['name']]);
    make('sessions', [['bookId'], ['date']]);
    make('entries', [['bookId'], ['kind'], ['tags', true]]);
    make('goals');
    make('meta', [], 'key');
  },
];

export function openDB(name = DB_NAME, migrations = MIGRATIONS) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, migrations.length);
    let failure;
    req.onupgradeneeded = e => {
      // A throwing migration aborts the whole upgrade, leaving the old version and data intact.
      try {
        for (let v = e.oldVersion; v < migrations.length; v++) migrations[v](req.result, req.transaction);
      } catch (err) { failure = err; req.transaction.abort(); }
    };
    req.onblocked = () => dispatchEvent(new CustomEvent('db-blocked'));
    req.onerror = () => reject(failure ?? req.error);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dispatchEvent(new CustomEvent('db-outdated')); };
      resolve(db);
    };
  });
}

export const wrap = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

/** Runs `work` in one transaction: everything commits or nothing does. `work` may await only IDB requests. */
export function transaction(db, stores, mode, work) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let result, failure;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('Transaction aborted'));
    Promise.resolve()
      .then(() => work(n => tx.objectStore(n)))
      .then(r => { result = r; })
      .catch(err => { failure = err; try { tx.abort(); } catch { reject(err); } });
  });
}
