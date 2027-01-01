import * as repo from '../database/repo.js';

export const state = { books: [], shelves: [], sessions: [], entries: [], goals: [], settings: {}, lastBackup: 0, lastChange: 0 };
export const DEFAULTS = { theme: 'dark', lang: 'en', weekStart: 1, view: 'shelf', reminderDays: 14 };

export async function reload() {
  Object.assign(state, await repo.loadAll());
  state.settings = { ...DEFAULTS, ...await repo.getMeta('settings') };
  state.lastBackup = await repo.getMeta('lastBackup') ?? 0;
  state.lastChange = await repo.getMeta('lastChange') ?? 0;
}
export const bookById = id => state.books.find(b => b.id === id);
export async function setSetting(key, value) {
  state.settings = { ...state.settings, [key]: value };
  await repo.setMeta('settings', state.settings);
}
