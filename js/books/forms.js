import { h } from '../core/dom.js';
import { t, statusLabel } from '../core/i18n.js';
import { today } from '../core/dates.js';
import { splitTags } from '../core/text.js';
import { state } from '../core/store.js';
import { save, newId } from '../database/repo.js';
import { formDialog, confirmDialog } from '../ui/components.js';
import { STATUSES, ValidationError, cleanBook, applyStatus, findDuplicate, validIsbn, cleanIsbn } from './model.js';

async function resizeImage(file) {
  try {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 400 / img.width, 600 / img.height);
    const canvas = h('canvas', { width: Math.round(img.width * scale) || 1, height: Math.round(img.height * scale) || 1 });
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } catch { throw new ValidationError('cover', 'image'); }
}

export function bookForm(book, preset = {}) {
  const b = book ?? { status: 'want', tags: [], categories: [], shelfIds: [], ...preset };
  const f = (name, type, more = {}) => ({ name, label: t(name), type, value: b[name], ...more });
  const fields = [
    f('title', 'text', { wide: true }), f('author', 'text'),
    f('status', 'select', { options: STATUSES.map(s => [s, statusLabel(s)]) }),
    f('pageCount', 'number', { value: b.pageCount || '' }), f('basePage', 'number', { value: b.basePage || '' }),
    f('rating', 'select', { options: [0, 1, 2, 3, 4, 5].map(n => [n, n ? '★'.repeat(n) : '—']) }),
    f('genre', 'text'), f('startDate', 'date'), f('finishDate', 'date'),
    f('description', 'textarea', { wide: true }),
    f('categories', 'text', { value: b.categories.join(', ') }), f('tags', 'text', { value: b.tags.join(', ') }),
    f('isbn', 'text'), f('publisher', 'text'), f('year', 'number'), f('language', 'text'),
    f('cover', 'file', { accept: 'image/png,image/jpeg,image/webp,image/gif', wide: true }),
    ...(b.cover ? [{ name: 'removeCover', label: t('removeCover'), type: 'checkbox' }] : []),
    f('comments', 'textarea', { wide: true }),
    ...(state.shelves.length ? [{ name: 'shelfIds', label: t('onShelves'), type: 'checks', options: state.shelves.map(s => [s.id, s.name]), value: b.shelfIds }] : []),
  ];
  return formDialog({
    title: t(book ? 'editBook' : 'addBook'), fields,
    onSubmit: async v => {
      if (v.isbn.trim() && v.isbn !== book?.isbn && !validIsbn(v.isbn)) throw new ValidationError('isbn', 'isbn');
      const cover = v.cover ? await resizeImage(v.cover) : v.removeCover ? '' : b.cover ?? '';
      let next = cleanBook({
        ...b, ...v, id: book?.id ?? newId(), cover, isbn: v.isbn ? cleanIsbn(v.isbn) : '', year: v.year,
        shelfIds: v.shelfIds ?? b.shelfIds, tags: splitTags(v.tags), categories: splitTags(v.categories), rating: Number(v.rating),
      });
      if ((next.startDate > today())) throw new ValidationError('startDate', 'future');
      if ((next.finishDate > today())) throw new ValidationError('finishDate', 'future');
      // A newly typed finish date would be discarded for an unfinished status, so say so instead.
      if (v.finishDate && v.finishDate !== (book?.finishDate ?? '') && next.status !== 'completed') throw new ValidationError('finishDate', 'unfinished');
      next = applyStatus(book, next);
      const twin = !book && findDuplicate(next, state.books);
      if (twin && !await confirmDialog(t('duplicate', { t: twin.title }))) return false;
      await save('books', next);
    },
  });
}
