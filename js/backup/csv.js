export const CSV_COLUMNS = ['title', 'author', 'isbn', 'publisher', 'year', 'language', 'genre', 'pageCount', 'status', 'rating', 'startDate', 'finishDate', 'tags', 'categories', 'comments', 'archived'];
const cell = v => {
  let s = Array.isArray(v) ? v.join('; ') : String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheets executing cell contents
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
// The BOM makes Excel read Arabic correctly.
export const toCSV = books => '\ufeff' + [CSV_COLUMNS, ...books.map(b => CSV_COLUMNS.map(c => b[c]))].map(r => r.map(cell).join(',')).join('\r\n');
