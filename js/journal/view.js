import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { matches, splitTags } from '../core/text.js';
import { markdown } from '../core/markdown.js';
import { state, bookById } from '../core/store.js';
import { save, remove, newId } from '../database/repo.js';
import { formDialog, confirmDialog, button, select, empty, refresh } from '../ui/components.js';

export function entryForm(entry, preset = {}) {
  const e = entry ?? { kind: 'note', bookId: '', tags: [], ...preset };
  return formDialog({
    title: t(entry ? 'editEntry' : e.kind === 'quote' ? 'addQuote' : 'addNote'),
    fields: [
      { name: 'kind', label: t('kind'), type: 'select', value: e.kind, options: [['note', t('k_note')], ['quote', t('k_quote')]] },
      { name: 'bookId', label: t('book'), type: 'select', value: e.bookId, options: [['', t('noBook')], ...state.books.map(b => [b.id, b.title])] },
      { name: 'title', label: t('title'), value: e.title, wide: true },
      { name: 'body', label: t('body'), type: 'textarea', rows: 8, value: e.body, wide: true },
      { name: 'page', label: t('page'), value: e.page },
      { name: 'tags', label: t('tags'), value: e.tags.join(', ') },
      { name: 'favorite', label: t('favorite'), type: 'checkbox', value: e.favorite },
    ],
    onSubmit: v => save('entries', { ...e, ...v, id: entry?.id ?? newId(), tags: splitTags(v.tags) }),
  });
}

export function entryCard(e) {
  const book = bookById(e.bookId);
  return h('article', { class: 'card ' + e.kind },
    e.title ? h('h3', { dir: 'auto' }, e.title) : null,
    markdown(e.body),
    h('p', { class: 'muted', dir: 'auto' }, [e.favorite ? '★' : '', book?.title, e.page ? t('pageRef', { p: e.page }) : '', ...e.tags.map(x => '#' + x)].filter(Boolean).join('  ')),
    h('div', { class: 'actions start' }, button(t('edit'), () => entryForm(e), 'ghost small'),
      button(t('del'), async () => { if (await confirmDialog(t('deleteItem'), true)) { await remove('entries', e.id); refresh(); } }, 'ghost small')));
}

const f = { q: '', kind: '', fav: false };
export function journalView() {
  const out = h('div', { class: 'cards' });
  const draw = () => {
    const list = state.entries.filter(e => (!f.kind || e.kind === f.kind) && (!f.fav || e.favorite)
      && (!f.q || matches(f.q, e.title, e.body, e.tags, bookById(e.bookId)?.title))).sort((a, b) => b.updatedAt - a.updatedAt);
    out.replaceChildren(...(list.length ? list.map(entryCard) : [empty(t('noEntries'))]));
  };
  draw();
  return [
    h('header', { class: 'page-head' }, h('h1', {}, t('journal')), h('div', { class: 'actions' }, button(t('addNote'), () => entryForm()), button(t('addQuote'), () => entryForm(null, { kind: 'quote' }), 'ghost'))),
    h('div', { class: 'toolbar' },
      h('input', { type: 'search', class: 'grow', dir: 'auto', value: f.q, placeholder: t('searchNotes'), 'aria-label': t('searchNotes'), oninput: e => { f.q = e.target.value; draw(); } }),
      select(t('kind'), f.kind, [['', t('allKinds')], ['note', t('k_note')], ['quote', t('k_quote')]], v => { f.kind = v; draw(); }),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: f.fav, onchange: e => { f.fav = e.target.checked; draw(); } }), t('favOnly'))),
    out,
  ];
}
