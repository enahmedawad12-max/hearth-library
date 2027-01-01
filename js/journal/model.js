import { id, str, list, stamps, ValidationError } from '../books/model.js';

export function cleanEntry(r) {
  if (r.kind !== 'note' && r.kind !== 'quote') throw new ValidationError('kind', 'type');
  return {
    id: id(r.id), kind: r.kind, bookId: r.bookId ? id(r.bookId, 'bookId') : '',
    title: str(r.title, 'title', 300), body: str(r.body, 'body', 50000, true), page: str(r.page, 'page', 40),
    tags: list(r.tags, 'tags', (x, f) => str(x, f, 100)), favorite: r.favorite === true, ...stamps(r),
  };
}
