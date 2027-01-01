import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { state } from '../core/store.js';
import { save, remove, newId } from '../database/repo.js';
import { formDialog, confirmDialog, button, empty, refresh } from '../ui/components.js';
import { bookItems } from '../books/views.js';

function shelfForm(shelf) {
  return formDialog({
    title: t(shelf ? 'editShelf' : 'addShelf'),
    fields: [{ name: 'name', label: t('name'), value: shelf?.name, wide: true }, { name: 'description', label: t('description'), type: 'textarea', value: shelf?.description, wide: true }],
    onSubmit: v => save('shelves', { ...shelf, ...v, id: shelf?.id ?? newId() }),
  });
}

export const shelvesView = () => [
  h('header', { class: 'page-head' }, h('h1', {}, t('shelves')), button(t('addShelf'), () => shelfForm())),
  state.shelves.length ? [...state.shelves].sort((a, b) => a.name.localeCompare(b.name)).map(s => {
    const books = state.books.filter(b => !b.archived && b.shelfIds.includes(s.id));
    return h('section', {}, h('h2', { dir: 'auto' }, s.name), s.description ? h('p', { class: 'muted', dir: 'auto' }, s.description) : null,
      books.length ? bookItems(books, 'shelf') : empty(t('shelfEmpty')),
      h('div', { class: 'actions start' }, button(t('edit'), () => shelfForm(s), 'ghost small'),
        button(t('del'), async () => { if (await confirmDialog(t('deleteShelf', { t: s.name }), true)) { await remove('shelves', s.id); refresh(); } }, 'ghost small')));
  }) : empty(t('noShelves')),
];
