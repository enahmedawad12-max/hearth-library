import { h } from '../core/dom.js';
import { t, statusLabel, fmtDate } from '../core/i18n.js';
import { matches, normalize } from '../core/text.js';
import { state, bookById, setSetting } from '../core/store.js';
import { save, remove } from '../database/repo.js';
import { progress } from '../reading/stats.js';
import { STATUSES, applyStatus } from './model.js';
import { bookForm } from './forms.js';
import { sessionForm, sessionList } from '../reading/view.js';
import { entryForm, entryCard } from '../journal/view.js';
import { bar, button, select, empty, confirmDialog, refresh, toast, errorText } from '../ui/components.js';

export const filters = { q: '', status: '', shelf: '', genre: '', language: '', tag: '', archived: false, sort: 'added' };

const hash = s => [...s].reduce((a, c) => (a * 31 + c.codePointAt(0)) >>> 0, 7);
const CLOTH = ['#6d2e2a', '#24483a', '#283c5c', '#6b4a1f', '#4a2f4e', '#3d4238', '#7a3f1d', '#1f4a52'];
const cloth = b => CLOTH[hash(b.title) % CLOTH.length];

export const coverEl = b => b.cover
  ? h('img', { class: 'cover', src: b.cover, alt: '' })
  : h('span', { class: 'cover blank', style: { '--cloth': cloth(b) }, 'aria-hidden': 'true' }, h('span', { dir: 'auto' }, b.title));

const link = (b, cls, ...kids) => h('a', { class: cls, href: '#/book/' + b.id, 'aria-label': `${b.title}${b.author ? ' — ' + b.author : ''}` }, kids);

export function bookItems(books, view) {
  if (view === 'shelf') return h('div', { class: 'bookcase' }, books.map(b => h('a', {
    class: 'spine', href: '#/book/' + b.id, title: `${b.title} — ${b.author}`, 'aria-label': `${b.title} — ${b.author}`,
    style: { '--cloth': cloth(b), '--w': Math.max(34, Math.min(68, 30 + (b.pageCount || 250) / 18)) + 'px', '--h': 168 + hash(b.title + b.author) % 36 + 'px' },
  }, h('span', { dir: 'auto' }, b.title))));
  if (view === 'list') return h('ul', { class: 'rows' }, books.map(b => h('li', {}, link(b, 'row', coverEl(b),
    h('span', { class: 'grow' }, h('strong', { dir: 'auto' }, b.title), h('small', { dir: 'auto' }, b.author), bar(progress(b, state.sessions).percent, t('progress'))),
    h('small', {}, statusLabel(b.status))))));
  return h('div', { class: 'grid' }, books.map(b => link(b, 'tile', coverEl(b), h('strong', { dir: 'auto' }, b.title), h('small', { dir: 'auto' }, b.author))));
}

export function filterBooks(books, f, sessions) {
  const out = books.filter(b => b.archived === f.archived
    && (!f.status || b.status === f.status) && (!f.shelf || b.shelfIds.includes(f.shelf))
    && (!f.genre || b.genre === f.genre) && (!f.language || b.language === f.language)
    && (!f.tag || b.tags.some(x => normalize(x) === normalize(f.tag)))
    && (!f.q || matches(f.q, b.title, b.author, b.isbn, b.publisher, b.genre, b.tags, b.categories, b.description)));
  const text = key => (a, b) => a[key].localeCompare(b[key], undefined, { sensitivity: 'base' });
  const sorts = {
    added: (a, b) => b.createdAt - a.createdAt, title: text('title'), author: text('author'),
    rating: (a, b) => b.rating - a.rating, progress: (a, b) => progress(b, sessions).percent - progress(a, sessions).percent,
  };
  return out.sort(sorts[f.sort]);
}

export function libraryView() {
  const results = h('div'), count = h('p', { class: 'muted', 'aria-live': 'polite' });
  const draw = () => {
    const books = filterBooks(state.books, filters, state.sessions);
    count.textContent = t('bookCount', { n: books.length });
    results.replaceChildren(books.length ? bookItems(books, state.settings.view)
      : state.books.length ? empty(t('noMatch')) : empty(t('noBooks'), button(t('addBook'), () => bookForm())));
  };
  const pick = (key, label, options) => select(label, filters[key], [['', label], ...options], v => { filters[key] = v; draw(); });
  const unique = values => [...new Set(values.filter(Boolean))].sort().map(v => [v, v]);
  draw();
  return [
    h('header', { class: 'page-head' }, h('h1', {}, t('library')), button(t('addBook'), () => bookForm())),
    h('div', { class: 'toolbar' },
      h('input', { type: 'search', class: 'grow', dir: 'auto', value: filters.q, placeholder: t('search'), 'aria-label': t('search'), oninput: e => { filters.q = e.target.value; draw(); } }),
      select(t('sortBy'), filters.sort, ['added', 'title', 'author', 'rating', 'progress'].map(s => [s, `${t('sortBy')}: ${t('s_' + s)}`]), v => { filters.sort = v; draw(); })),
    h('div', { class: 'toolbar' },
      pick('status', t('allStatuses'), STATUSES.map(s => [s, statusLabel(s)])),
      pick('shelf', t('allShelves'), state.shelves.map(s => [s.id, s.name])),
      pick('genre', t('allGenres'), unique(state.books.map(b => b.genre))),
      pick('language', t('allLanguages'), unique(state.books.map(b => b.language))),
      pick('tag', t('allTags'), unique(state.books.flatMap(b => b.tags))),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: filters.archived, onchange: e => { filters.archived = e.target.checked; draw(); } }), t('showArchived'))),
    h('div', { class: 'toolbar segmented', role: 'group' }, ['shelf', 'grid', 'list'].map(v => h('button', {
      type: 'button', 'aria-pressed': String(state.settings.view === v),
      onclick: async () => { await setSetting('view', v); refresh(); },
    }, t('view' + v[0].toUpperCase() + v.slice(1))))),
    count, results,
  ];
}

export function bookView(id) {
  const b = bookById(id);
  if (!b) return [empty(t('notFound'))];
  const p = progress(b, state.sessions);
  const act = fn => async () => { try { await fn(); await refresh(); } catch (e) { toast(errorText(e)); } };
  const detail = (label, value) => value ? [h('dt', {}, label), h('dd', { dir: 'auto' }, value)] : null;
  const entries = state.entries.filter(e => e.bookId === id);
  return [
    h('article', { class: 'book-hero' }, coverEl(b), h('div', { class: 'grow' },
      h('h1', { dir: 'auto' }, b.title), h('p', { class: 'byline', dir: 'auto' }, b.author),
      b.rating ? h('p', { class: 'stars', 'aria-label': `${b.rating}/5` }, '★'.repeat(b.rating) + '☆'.repeat(5 - b.rating)) : null,
      select(t('status'), b.status, STATUSES.map(s => [s, statusLabel(s)]), v => act(() => save('books', applyStatus(b, { ...b, status: v })))()),
      h('p', {}, b.pageCount ? `${t('pageOf', { a: p.page, b: b.pageCount })} (${p.percent}%)` : t('pagesRead', { n: p.page })),
      b.pageCount ? bar(p.percent, t('progress')) : null,
      h('div', { class: 'actions start' },
        button(t('logSession'), () => sessionForm(null, b.id)), button(t('edit'), () => bookForm(b), 'ghost'),
        button(t(b.archived ? 'unarchive' : 'archive'), act(() => save('books', { ...b, archived: !b.archived })), 'ghost'),
        button(t('del'), async () => {
          if (!await confirmDialog(t('deleteBook', { t: b.title }), true)) return;
          await act(async () => { await remove('books', b.id); location.hash = '#/library'; })();
        }, 'danger')))),
    b.description ? h('section', {}, h('h2', {}, t('description')), h('p', { class: 'prose', dir: 'auto' }, b.description)) : null,
    b.comments ? h('section', {}, h('h2', {}, t('comments')), h('p', { class: 'prose', dir: 'auto' }, b.comments)) : null,
    h('section', {}, h('h2', {}, t('details')), h('dl', {},
      detail(t('genre'), b.genre), detail(t('categories'), b.categories.join(', ')), detail(t('tags'), b.tags.join(', ')),
      detail(t('isbn'), b.isbn), detail(t('publisher'), b.publisher), detail(t('year'), b.year == null ? '' : String(b.year)),
      detail(t('language'), b.language), detail(t('startDate'), fmtDate(b.startDate)), detail(t('finishDate'), fmtDate(b.finishDate)),
      detail(t('onShelves'), state.shelves.filter(s => b.shelfIds.includes(s.id)).map(s => s.name).join(', ')))),
    h('section', {}, h('h2', {}, t('sessions')), sessionList(state.sessions.filter(s => s.bookId === id))),
    h('section', {}, h('h2', {}, t('notesQuotes')),
      h('div', { class: 'actions start' }, button(t('addNote'), () => entryForm(null, { bookId: id, kind: 'note' }), 'ghost'), button(t('addQuote'), () => entryForm(null, { bookId: id, kind: 'quote' }), 'ghost')),
      h('div', { class: 'cards' }, entries.map(entryCard))),
  ];
}
