import { h } from '../core/dom.js';
import { t, fmtDate } from '../core/i18n.js';
import { today } from '../core/dates.js';
import { state } from '../core/store.js';
import { finishes } from '../books/model.js';
import { streaks, totals } from '../reading/stats.js';
import { bookItems } from '../books/views.js';
import { bookForm } from '../books/forms.js';
import { sessionForm } from '../reading/view.js';
import { entryForm, entryCard } from '../journal/view.js';
import { goalCard, measure, goalForm } from '../goals/view.js';
import { button, empty, select, refresh } from '../ui/components.js';
import { backupDue, exportBackup } from '../backup/view.js';

export function homeView() {
  const now = today(), live = state.books.filter(b => !b.archived);
  const open = live.filter(b => b.status === 'reading' || b.status === 'rereading');
  const goals = state.goals.filter(g => { const p = measure(g); return !p.ended && !p.upcoming; });
  const year = totals(state.sessions, now.slice(0, 4) + '-01-01', now);
  const finished = state.books.flatMap(finishes).filter(d => d.startsWith(now.slice(0, 4))).length;
  const stat = (label, value) => h('div', { class: 'stat' }, h('strong', {}, value), h('span', {}, label));
  const section = (title, body) => h('section', {}, h('h2', {}, title), body);
  return [
    h('header', { class: 'page-head' }, h('h1', {}, t('app'))),
    backupDue() ? h('div', { class: 'notice', role: 'status' }, h('span', {}, t('reminder')), button(t('backupNow'), async () => { await exportBackup(); refresh(); }, 'small')) : null,
    h('div', { class: 'actions start' }, button(t('addBook'), () => bookForm()), button(t('logSession'), () => sessionForm(), 'ghost'), button(t('addNote'), () => entryForm(), 'ghost'), button(t('addGoal'), () => goalForm(), 'ghost')),
    section(t('currentlyReading'), open.length ? bookItems(open, 'list') : empty(t('nothingReading'))),
    h('div', { class: 'stats' }, stat(t('streak'), streaks(state.sessions, now).current), stat(`${t('finishedBooks')} (${now.slice(0, 4)})`, finished), stat(`${t('totalPages')} (${now.slice(0, 4)})`, year.pages)),
    section(t('activeGoals'), goals.length ? h('div', { class: 'cards' }, goals.slice(0, 4).map(g => goalCard(g, false))) : empty(t('noGoals'))),
    section(t('recentBooks'), live.length ? bookItems([...live].sort((a, b) => b.createdAt - a.createdAt).slice(0, 12), 'shelf') : empty(t('noBooks'))),
    section(t('recentNotes'), state.entries.length ? h('div', { class: 'cards' }, [...state.entries].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3).map(entryCard)) : empty(t('noNotes'))),
  ];
}

let year = '';
const chart = (title, values) => {
  const max = Math.max(1, ...values);
  return h('section', {}, h('h2', {}, title), h('ol', { class: 'chart' }, values.map((v, i) => {
    const label = fmtDate(`2023-${String(i + 1).padStart(2, '0')}-01`, { month: 'short' });
    return h('li', { 'aria-label': `${label}: ${v}` }, h('b', {}, v ? String(v) : ''), h('i', { style: { height: (v / max) * 100 + 'px' } }), h('span', {}, label));
  })));
};

export function statsView() {
  year ||= today().slice(0, 4);
  const years = [...new Set([today().slice(0, 4), ...state.sessions.map(s => s.date.slice(0, 4)), ...state.books.flatMap(finishes).map(d => d.slice(0, 4))])].sort().reverse();
  const reads = state.books.flatMap(b => finishes(b).filter(d => d.startsWith(year)).map(d => ({ b, d })));
  const sum = totals(state.sessions, year + '-01-01', year + '-12-31');
  const rated = reads.filter(r => r.b.rating);
  const genres = Object.entries(reads.reduce((m, r) => (r.b.genre ? { ...m, [r.b.genre]: (m[r.b.genre] ?? 0) + 1 } : m), {})).sort((a, b) => b[1] - a[1]);
  const months = [...Array(12).keys()].map(i => `${year}-${String(i + 1).padStart(2, '0')}`);
  const stat = (label, value) => h('div', { class: 'stat' }, h('strong', {}, value), h('span', {}, label));
  return [
    h('header', { class: 'page-head' }, h('h1', {}, t('yearStats')), select(t('yearStats'), year, years.map(y => [y, y]), v => { year = v; refresh(); })),
    h('div', { class: 'stats' }, stat(t('finishedBooks'), reads.length), stat(t('totalPages'), sum.pages), stat(t('totalMin'), sum.minutes), stat(t('readDays'), sum.days),
      stat(t('avgRating'), rated.length ? (rated.reduce((a, r) => a + r.b.rating, 0) / rated.length).toFixed(1) : '—')),
    reads.length || sum.days ? [
      chart(t('byMonth'), months.map(m => reads.filter(r => r.d.startsWith(m)).length)),
      chart(t('pagesByMonth'), months.map(m => totals(state.sessions, m + '-01', m + '-31').pages)),
      genres.length ? h('section', {}, h('h2', {}, t('genres')), h('dl', {}, genres.map(([g, n]) => [h('dt', { dir: 'auto' }, g), h('dd', {}, String(n))]))) : null,
    ] : empty(t('noData')),
  ];
}
