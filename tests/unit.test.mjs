import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { isDay, addDays, periodRange } from '../js/core/dates.js';
import { matches, splitTags } from '../js/core/text.js';
import { cleanBook, applyStatus, finishes, findDuplicate, validIsbn } from '../js/books/model.js';
import { cleanSession, progress, streaks } from '../js/reading/stats.js';
import { cleanGoal, goalProgress } from '../js/goals/progress.js';
import { createBackup, parseBackup } from '../js/backup/format.js';
import { toCSV } from '../js/backup/csv.js';
import { STRINGS } from '../js/core/i18n.js';

const book = (o = {}) => cleanBook({ id: 'b1', title: 'Dune', author: 'Herbert', status: 'reading', pageCount: 400, ...o });
const session = (o = {}) => cleanSession({ id: 's1', bookId: 'b1', date: '2026-03-01', pages: 10, ...o });

test('dates: validation, leap years, period boundaries', () => {
  assert.ok(isDay('2024-02-29')); assert.ok(!isDay('2026-02-29')); assert.ok(!isDay('2026-13-01'));
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.deepEqual(periodRange('month', '2024-02-10'), ['2024-02-01', '2024-02-29']);
  assert.deepEqual(periodRange('week', '2026-12-31', 6), ['2026-12-26', '2027-01-01']);
});
test('search folds Arabic variants, harakat, digits and Latin accents', () => {
  assert.ok(matches('احمد', 'أَحْمَدُ')); assert.ok(matches('مكتبه', 'مكتبة')); assert.ok(matches('123', '١٢٣'));
  assert.ok(matches('bronte emily', 'Emily Brontë')); assert.ok(!matches('tolstoy', 'Austen'));
  assert.deepEqual(splitTags('شعر، أدب, شعر'), ['شعر', 'أدب']);
});
test('book validation rejects bad input', () => {
  for (const bad of [{ title: ' ' }, { status: 'x' }, { pageCount: -1 }, { pageCount: 1.5 }, { rating: 6 }, { cover: 'https://evil/x.png' }, { startDate: '2026-02-02', finishDate: '2026-01-01' }])
    assert.throws(() => book(bad), JSON.stringify(bad));
  assert.equal(book({ pageCount: '٣٠٠' }).pageCount, 300);
});
test('ISBN and duplicates', () => {
  assert.ok(validIsbn('978-0-306-40615-7')); assert.ok(validIsbn('0-306-40615-2')); assert.ok(!validIsbn('9780306406158'));
  assert.ok(findDuplicate(book({ id: 'b2', title: 'DUNE' }), [book()]));
  assert.ok(!findDuplicate(book(), [book()]));
});
test('progress follows session edits and clamps', () => {
  assert.deepEqual(progress(book(), [session({ pages: 100 })]), { page: 100, percent: 25 });
  assert.equal(progress(book(), [session({ pages: 40 })]).page, 40);
  assert.equal(progress(book({ basePage: 390 }), [session({ pages: 50 })]).page, 400);
  assert.throws(() => session({ pages: 0, minutes: 0 }));
});
test('re-reading starts a new cycle and keeps the earlier finish', () => {
  const first = applyStatus(book(), book({ status: 'completed' }), '2026-02-01');
  const again = applyStatus(first, { ...first, status: 'rereading' }, '2026-05-01');
  assert.equal(again.cycle, 2); assert.equal(progress(again, [session({ pages: 100 })]).page, 0);
  const second = applyStatus(again, { ...again, status: 'completed' }, '2026-06-01');
  assert.deepEqual(finishes(second), ['2026-02-01', '2026-06-01']);
});
test('streaks survive until a full day is missed', () => {
  const s = ['2026-03-01', '2026-03-02', '2026-03-03'].map(date => ({ date }));
  assert.equal(streaks(s, '2026-03-04').current, 3);
  assert.equal(streaks(s, '2026-03-05').current, 0);
  assert.equal(streaks(s, '2026-03-05').longest, 3);
});
test('goals count only their own period', () => {
  const g = cleanGoal({ id: 'g', metric: 'pages', period: 'month', target: '50' });
  assert.equal(goalProgress(g, [], [session({ pages: 25 }), session({ id: 's2', date: '2026-02-28' })], '2026-03-15').percent, 50);
  const c = cleanGoal({ id: 'c', metric: 'books', period: 'custom', target: 1, start: '2026-01-01', end: '2026-01-31' });
  assert.ok(goalProgress(c, [book({ status: 'completed', finishDate: '2026-01-05' })], [], '2026-03-01').done);
  assert.throws(() => cleanGoal({ ...c, end: '2025-01-01' }));
  assert.throws(() => cleanGoal({ ...g, target: 0 }));
});
test('backup round-trips and rejects damaged files', async () => {
  const data = { books: [book()], shelves: [], sessions: [session()], entries: [], goals: [] };
  const text = await createBackup(data);
  assert.deepEqual((await parseBackup(text)).data.books, data.books);
  const code = async t => parseBackup(t).then(() => 'accepted', e => e.code);
  assert.equal(await code('{oops'), 'json');
  assert.equal(await code('{"a":1}'), 'foreign');
  assert.equal(await code(text.replace('Dune', 'Dunx')), 'checksum');
  assert.equal(await code(text.replace('"format":1', '"format":9')), 'newer');
  assert.equal(await code(await createBackup({ ...data, books: [] })), 'record');
  assert.equal(await code(await createBackup({ ...data, books: [book(), book()] })), 'record');
});
test('CSV escapes quotes and neutralises formulas', () => {
  const csv = toCSV([book({ title: '=HYPERLINK("x")', author: 'a,b' })]);
  assert.ok(csv.startsWith('\ufefftitle,')); assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`)); assert.ok(csv.includes('"a,b"'));
});
test('every literal translation key exists in both languages', () => {
  const files = d => readdirSync(d).flatMap(n => statSync(`${d}/${n}`).isDirectory() ? files(`${d}/${n}`) : [`${d}/${n}`]);
  for (const f of files('js')) for (const [, k] of readFileSync(f, 'utf8').matchAll(/\bt\('([\w]+)'[,)]/g)) assert.ok(STRINGS[k], `${f}: ${k}`);
  for (const [k, v] of Object.entries(STRINGS)) assert.ok(v.length === 2 && v[0] && v[1], k);
});
test('theme text colours meet WCAG AA contrast', () => {
  const css = readFileSync('css/themes.css', 'utf8');
  const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((a, c, i) => a + c * [.2126, .7152, .0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const blocks = [...css.matchAll(/\{([^}]*--bg[^}]*)\}/g)].map(m => Object.fromEntries([...m[1].matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map(x => [x[1], x[2]])));
  assert.equal(blocks.length, 2);
  for (const c of blocks) {
    for (const bg of ['bg', 'surface', 'raised']) for (const fg of ['text', 'muted', 'brass', 'error'])
      assert.ok(ratio(c[fg], c[bg]) >= 4.5, `${fg} on ${bg}: ${ratio(c[fg], c[bg]).toFixed(2)}`);
    assert.ok(ratio(c['on-brass'], c.brass) >= 4.5); assert.ok(ratio(c['on-danger'], c.danger) >= 4.5);
  }
});
