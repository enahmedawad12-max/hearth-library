import { CLEANERS } from '../database/repo.js';
import { STORES } from '../database/db.js';

export const FORMAT = 1;
export class BackupError extends Error { constructor(code, detail = '') { super(`${code} ${detail}`); this.code = code; this.detail = detail; } }

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function createBackup(data) {
  return JSON.stringify({ app: 'hearth-library', format: FORMAT, exportedAt: new Date().toISOString(), checksum: await sha256(JSON.stringify(data)), data });
}

/** Rejects the whole file on the first problem; nothing is written until every record has passed. */
export async function parseBackup(text) {
  let file;
  try { file = JSON.parse(text); } catch { throw new BackupError('json'); }
  if (file?.app !== 'hearth-library' || !file.data) throw new BackupError('foreign');
  if (!Number.isInteger(file.format) || file.format < 1) throw new BackupError('foreign');
  if (file.format > FORMAT) throw new BackupError('newer');
  if (file.checksum !== await sha256(JSON.stringify(file.data))) throw new BackupError('checksum');
  const data = {};
  for (const n of STORES) {
    if (!Array.isArray(file.data[n])) throw new BackupError('record', n);
    const seen = new Set();
    data[n] = file.data[n].map((r, i) => {
      try {
        const clean = CLEANERS[n](r);
        if (seen.has(clean.id)) throw new Error('duplicate id');
        seen.add(clean.id);
        return clean;
      } catch (e) { throw new BackupError('record', `${n} #${i + 1} (${e.message})`); }
    });
  }
  const books = new Set(data.books.map(b => b.id));
  if (data.sessions.some(s => !books.has(s.bookId))) throw new BackupError('record', 'sessions → books');
  return { data, exportedAt: String(file.exportedAt ?? '') };
}
