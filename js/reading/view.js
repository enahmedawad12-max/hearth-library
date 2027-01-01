import { h } from '../core/dom.js';
import { t, fmtDate, getLang } from '../core/i18n.js';
import { today, addDays, periodRange, toUTC, weekStartOf } from '../core/dates.js';
import { state, bookById } from '../core/store.js';
import { saveSession, remove, newId, getMeta, setMeta } from '../database/repo.js';
import { ValidationError } from '../books/model.js';
import { applyStatus } from '../books/model.js';
import { cleanSession, progress, byDay, streaks, totals } from './stats.js';
import { formDialog, confirmDialog, button, empty, refresh } from '../ui/components.js';

export function sessionForm(session, bookId, preset = {}) {
  const books = state.books.filter(b => !b.archived || b.id === bookId || b.id === session?.bookId);
  if (!books.length) return formDialog({ title: t('logSession'), fields: [], extra: h('p', {}, t('needBook')), onSubmit: () => {} });
  const s = session ?? { bookId: bookId ?? (books.find(b => b.status === 'reading') ?? books[0]).id, date: today(), ...preset };
  return formDialog({
    title: t(session ? 'editSession' : 'logSession'),
    fields: [
      { name: 'bookId', label: t('book'), type: 'select', wide: true, value: s.bookId, options: books.map(b => [b.id, b.title]) },
      { name: 'date', label: t('date'), type: 'date', value: s.date, max: today() },
      { name: 'pages', label: t('pages'), type: 'number', value: s.pages || '' },
      { name: 'minutes', label: t('minutes'), type: 'number', value: s.minutes || '' },
      { name: 'note', label: t('note'), type: 'textarea', wide: true, rows: 2, value: s.note },
    ],
    onSubmit: async v => {
      const book = bookById(v.bookId);
      const sameBook = session?.bookId === v.bookId;
      const next = cleanSession({ ...s, ...v, id: session?.id ?? newId(), cycle: sameBook ? session.cycle : book.cycle });
      if (next.date > today()) throw new ValidationError('date', 'future');
      const others = state.sessions.filter(x => x.id !== next.id);
      if (book.pageCount && next.cycle === book.cycle && book.status !== 'completed') {
        const left = book.pageCount - progress(book, others).page;
        if (next.pages > left) { const e = new ValidationError('pages', 'over'); e.vars = { n: left }; throw e; }
      }
      let changed = null;
      if (!session && ['want', 'onhold', 'abandoned'].includes(book.status)) changed = applyStatus(book, { ...book, status: 'reading' }, next.date);
      const current = changed ?? book;
      if (current.status !== 'completed' && current.pageCount && progress(current, [...others, next]).page >= current.pageCount
        && await confirmDialog(t('markDone'))) changed = applyStatus(current, { ...current, status: 'completed' }, next.date);
      await saveSession(next, changed);
    },
  });
}

export function sessionList(sessions) {
  if (!sessions.length) return empty(t('noSessions'));
  return h('ul', { class: 'rows sessions' }, [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 100).map(s => h('li', { class: 'row' },
    h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, bookById(s.bookId)?.title ?? ''),
      h('small', {}, [fmtDate(s.date), s.pages ? t('pagesShort', { n: s.pages }) : '', s.minutes ? t('minShort', { n: s.minutes }) : ''].filter(Boolean).join(' | ')),
      s.note ? h('small', { dir: 'auto' }, s.note) : null),
    button(t('edit'), () => sessionForm(s), 'ghost small'),
    button(t('del'), async () => { if (await confirmDialog(t('deleteItem'), true)) { await remove('sessions', s.id); refresh(); } }, 'ghost small'))));
}

let month = today().slice(0, 7), picked = '';

function calendar() {
  const [from, to] = periodRange('month', month + '-01');
  const days = byDay(state.sessions), first = state.settings.weekStart;
  const cells = [];
  for (let d = weekStartOf(from, first); d <= to || cells.length % 7; d = addDays(d, 1)) {
    const info = days.get(d);
    cells.push(d < from || d > to ? h('span') : h('button', {
      type: 'button', class: 'day' + (info ? ' read' : '') + (d === today() ? ' today' : ''), 'aria-pressed': String(picked === d),
      'aria-label': fmtDate(d) + (info ? `, ${t('pagesShort', { n: info.pages })}, ${t('minShort', { n: info.minutes })}` : ''),
      onclick: () => { picked = picked === d ? '' : d; refresh(); },
    }, h('span', {}, String(+d.slice(8))), info ? h('small', {}, String(info.pages || '✓')) : null));
  }
  const names = [0, 1, 2, 3, 4, 5, 6].map(i => new Intl.DateTimeFormat(getLang(), { weekday: 'short', timeZone: 'UTC' }).format(toUTC(addDays('2023-01-01', (first + i) % 7))));
  const move = n => () => { const d = toUTC(month + '-01'); d.setUTCMonth(d.getUTCMonth() + n); month = d.toISOString().slice(0, 7); picked = ''; refresh(); };
  return h('section', {}, h('h2', {}, t('calendar')),
    h('div', { class: 'month-nav' }, button(t('prev'), move(-1), 'ghost small'), h('strong', {}, fmtDate(from, { month: 'long', year: 'numeric' })), button(t('next'), move(1), 'ghost small')),
    h('div', { class: 'calendar' }, names.map(n => h('b', {}, n)), cells));
}

async function toggleTimer(since) {
  if (!since) { await setMeta('timer', Date.now()); return refresh(); }
  await setMeta('timer', 0);
  await refresh();
  sessionForm(null, undefined, { minutes: Math.max(1, Math.min(1440, Math.round((Date.now() - since) / 60000))) });
}

export async function readingView() {
  const now = today(), s = streaks(state.sessions, now), since = await getMeta('timer');
  const week = totals(state.sessions, ...periodRange('week', now, state.settings.weekStart)), day = totals(state.sessions, now, now);
  const stat = (label, value) => h('div', { class: 'stat' }, h('strong', {}, value), h('span', {}, label));
  return [
    h('header', { class: 'page-head' }, h('h1', {}, t('reading')), button(t('logSession'), () => sessionForm())),
    h('div', { class: 'actions start' }, button(t(since ? 'stopTimer' : 'startTimer'), () => toggleTimer(since), 'ghost'),
      since ? h('span', { class: 'muted' }, t('timerRunning', { t: new Date(since).toLocaleTimeString(getLang(), { timeStyle: 'short' }) })) : null),
    h('div', { class: 'stats' }, stat(t('streak'), s.current), stat(t('longest'), s.longest),
      stat(t('todayT'), `${t('pagesShort', { n: day.pages })}, ${t('minShort', { n: day.minutes })}`),
      stat(t('thisWeek'), `${t('pagesShort', { n: week.pages })}, ${t('minShort', { n: week.minutes })}`)),
    calendar(),
    h('section', {}, h('h2', {}, picked ? fmtDate(picked) : t('history')), sessionList(picked ? state.sessions.filter(x => x.date === picked) : state.sessions)),
  ];
}
