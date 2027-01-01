import { h } from '../core/dom.js';
import { t, fmtDate, setLang } from '../core/i18n.js';
import { today } from '../core/dates.js';
import { state, setSetting } from '../core/store.js';
import { loadAll, setMeta, getMeta, importData, integrity } from '../database/repo.js';
import { findDuplicate } from '../books/model.js';
import { createBackup, parseBackup, BackupError } from './format.js';
import { toCSV } from './csv.js';
import { button, select, confirmDialog, formDialog, download, toast, refresh, errorText } from '../ui/components.js';

export const backupDue = () => state.books.length + state.entries.length > 0 && state.lastChange > state.lastBackup
  && (!state.lastBackup || Date.now() - state.lastBackup > state.settings.reminderDays * 864e5);

export async function exportBackup() {
  download(`hearth-library-backup-${today()}.json`, await createBackup(await loadAll()), 'application/json');
  await setMeta('lastBackup', Date.now());
  state.lastBackup = Date.now();
}

async function chooseRestore(file, status) {
  status.textContent = '';
  try {
    const { data, exportedAt } = await parseBackup(await file.text());
    const dups = data.books.filter(b => !state.books.some(o => o.id === b.id) && findDuplicate(b, state.books)).length;
    formDialog({
      title: t('restore'),
      extra: h('div', {}, h('p', {}, t('preview', { d: fmtDate(exportedAt.slice(0, 10)), b: data.books.length, s: data.sessions.length, e: data.entries.length, g: data.goals.length, h: data.shelves.length })),
        dups ? h('p', {}, t('dupWarn', { n: dups })) : null),
      fields: [{ name: 'mode', label: t('mode'), type: 'select', wide: true, value: 'merge', options: [['merge', t('merge')], ['replace', t('replace')]] }],
      onSubmit: async ({ mode }) => {
        const r = await importData(data, mode);
        toast(t('restored', { a: r.added, k: r.skipped }));
      },
    });
  } catch (e) {
    status.textContent = e instanceof BackupError ? t('b_' + e.code, { d: e.detail }) : errorText(e);
  }
}

export async function settingsView() {
  const status = h('p', { class: 'form-error', role: 'alert' }), health = h('div', { 'aria-live': 'polite' });
  const persisted = await navigator.storage?.persisted?.() ?? false;
  const usage = (await navigator.storage?.estimate?.())?.usage ?? 0;
  const snapshot = await getMeta('snapshot');
  const set = async (k, v) => { await setSetting(k, v); if (k === 'lang') setLang(v); refresh(); };
  const row = (label, control) => h('label', { class: 'field' }, h('span', {}, label), control);
  const s = state.settings;
  const runCheck = async (repair) => {
    const r = await integrity(repair);
    if (repair) { await refresh(); return toast(t('saved')); }
    health.replaceChildren(h('p', {}, r.fixable || r.invalid ? t('problems', { f: r.fixable, i: r.invalid }) : t('healthy')), r.fixable ? button(t('repair'), () => runCheck(true), 'small') : '');
  };
  const file = h('input', { type: 'file', accept: '.json,application/json', id: 'restore-file', onchange: e => { const f = e.target.files[0]; if (f) chooseRestore(f, status); e.target.value = ''; } });
  return [
    h('header', { class: 'page-head' }, h('h1', {}, t('settings'))),
    h('section', {}, h('h2', {}, t('appearance')), h('div', { class: 'fields' },
      row(t('theme'), select(t('theme'), s.theme, [['dark', t('dark')], ['light', t('light')]], v => set('theme', v))),
      row(t('uiLang'), select(t('uiLang'), s.lang, [['en', 'English'], ['ar', 'العربية']], v => set('lang', v))),
      row(t('weekStart'), select(t('weekStart'), String(s.weekStart), [['6', t('sat')], ['0', t('sun')], ['1', t('mon')]], v => set('weekStart', Number(v)))),
      row(t('reminderEvery'), select(t('reminderEvery'), String(s.reminderDays), ['1', '7', '14', '30'].map(n => [n, n]), v => set('reminderDays', Number(v)))))),
    h('section', {}, h('h2', {}, t('backup')), h('p', { class: 'notice' }, t('retention')),
      h('p', {}, t('lastBackup', { d: state.lastBackup ? new Date(state.lastBackup).toLocaleString(s.lang) : t('never') })),
      h('div', { class: 'actions start' }, button(t('exportJson'), async () => { try { await exportBackup(); refresh(); } catch (e) { status.textContent = errorText(e); } }), button(t('exportCsv'), () => download(`hearth-library-books-${today()}.csv`, toCSV(state.books), 'text/csv;charset=utf-8'), 'ghost')),
      h('label', { class: 'field' }, h('span', {}, t('restore')), file), status,
      snapshot ? button(t('undoRestore'), async () => {
        if (!await confirmDialog(t('undoAsk', { d: new Date(snapshot.at).toLocaleString(s.lang) }))) return;
        await importData(snapshot.data, 'replace'); toast(t('saved')); refresh();
      }, 'ghost') : null,
      h('p', {}, t(persisted ? 'persistOn' : 'persistOff')), h('p', { class: 'muted' }, t('usage', { n: (usage / 1048576).toFixed(1) })),
      persisted ? null : button(t('persistAsk'), async () => { await navigator.storage?.persist?.(); refresh(); }, 'ghost')),
    h('section', {}, h('h2', {}, t('health')), button(t('check'), () => runCheck(false), 'ghost'), health),
  ];
}
