"""End-to-end tests in real Chromium. Needs: pip install playwright && playwright install chromium"""
import json, shutil, subprocess, sys, tempfile, time, traceback
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

SRC = Path(__file__).resolve().parent.parent
PORT = 8765
URL = f'http://localhost:{PORT}/index.html'
SHOTS = Path(tempfile.gettempdir()) / 'hearth-shots'
SHOTS.mkdir(exist_ok=True)
# Serve a copy so the update test can change files without touching the source.
ROOT = Path(tempfile.mkdtemp()) / 'app'
shutil.copytree(SRC, ROOT)
server = subprocess.Popen([sys.executable, str(ROOT / 'tools/serve.py'), str(PORT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
results, errors = [], []

def check(name):
    def wrap(fn):
        try:
            fn(); results.append((name, 'PASS', ''))
        except Exception as e:
            results.append((name, 'FAIL', str(e).split('Call log')[0].strip()[:400]))
            if page.locator('dialog').count(): page.evaluate("document.querySelectorAll('dialog').forEach(d=>d.close())")
    return wrap

def go(route):
    page.evaluate(f"location.hash='#/{route}'")
    expect(page).to_have_title(__import__('re').compile('.'))
    page.wait_for_timeout(150)

def click(name): page.locator('#main').get_by_role('button', name=name, exact=True).first.click()
def field(name): return page.locator(f'dialog [name="{name}"]')
def submit(): page.locator('dialog [type=submit]').click()
def closed(): expect(page.locator('dialog')).to_have_count(0)
def db(store): return page.evaluate("""async s => { const r = await import('./js/database/repo.js'); return (await r.loadAll())[s]; }""", store)
def open_book(title):
    go('library'); page.get_by_role('link', name=__import__('re').compile(title)).first.click()
    expect(page.locator('h1')).to_have_text(title)

def add_book(title, **values):
    go('library'); click('Add book'); field('title').fill(title)
    for k, v in values.items():
        f = field(k)
        if k in ('status', 'rating'): f.select_option(str(v))
        else: f.fill(str(v))
    submit()

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={'width': 1280, 'height': 900}, locale='en-US', accept_downloads=True)
    page = ctx.new_page()
    page.set_default_timeout(5000)
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL); page.wait_for_selector('html[data-ready]')

    @check('Add books, with validation messages')
    def _():
        go('library'); click('Add book'); submit()
        expect(page.locator('.form-error')).to_contain_text('required')
        field('title').fill('Dune'); field('isbn').fill('123'); submit()
        expect(page.locator('.form-error')).to_contain_text('ISBN')
        field('isbn').fill('978-0-306-40615-7'); field('author').fill('Frank Herbert'); field('pageCount').fill('400')
        field('genre').fill('Science fiction'); field('tags').fill('desert, classic'); submit(); closed()
        add_book('مقدمة ابن خلدون', author='ابن خلدون', pageCount=600)
        closed(); add_book('Emma', author='Jane Austen', pageCount=300, rating=4); closed()
        assert len(db('books')) == 3

    @check('Duplicate detection asks before adding')
    def _():
        add_book('dune', author='frank herbert')
        expect(page.locator('dialog').last).to_contain_text('already in your library')
        page.locator('dialog').last.get_by_role('button', name='Cancel').click()
        page.locator('dialog').get_by_role('button', name='Cancel').click(); closed()
        assert len(db('books')) == 3

    @check('Edit a book')
    def _():
        open_book('Emma'); click('Edit'); field('publisher').fill('Penguin'); submit(); closed()
        expect(page.locator('dl')).to_contain_text('Penguin')

    @check('A finish date on an unfinished book is refused, not silently dropped')
    def _():
        open_book('Emma'); click('Edit'); field('finishDate').fill('2026-01-05'); submit()
        expect(page.locator('.form-error')).to_contain_text('Completed')
        page.locator('dialog').get_by_role('button', name='Cancel').click(); closed()

    @check('Layout: placeholder covers stay small in list view on desktop')
    def _():
        go('library'); click('List'); assert page.locator('.row .cover').first.bounding_box()['width'] <= 50; click('Bookshelf')

    @check('Cover upload is resized and stored')
    def _():
        open_book('Emma'); click('Edit')
        field('cover').set_input_files(str(SRC / 'assets/icons/icon-512.png')); submit(); closed()
        assert next(b for b in db('books') if b['title'] == 'Emma')['cover'].startswith('data:image/jpeg')

    @check('Stored text is never interpreted as HTML')
    def _():
        add_book('<img src=x onerror=window.pwned=1>'); closed(); go('library')
        assert page.evaluate('window.pwned') is None
        b = next(b for b in db('books') if b['title'].startswith('<img'))
        page.evaluate(f"location.hash='#/book/{b['id']}'"); click('Delete')
        page.locator('[data-confirm]').click(); closed()
        expect(page.locator('h1')).to_have_text('Library'); assert len(db('books')) == 3

    @check('Search (Arabic without hamza, English) and filters, sorting, views')
    def _():
        go('library'); box = page.get_by_role('searchbox')
        for q, n in [('مقدمه', 1), ('خلدون', 1), ('herbert', 1), ('desert', 1), ('zzz', 0), ('', 3)]:
            box.fill(q); expect(page.locator('#main')).to_contain_text(f'Books: {n}')
        page.get_by_label('All genres').select_option('Science fiction'); expect(page.locator('#main')).to_contain_text('Books: 1')
        page.get_by_label('All genres').select_option('')
        page.get_by_label('Sort by').select_option('title')
        for view, sel, label in [('list', '.rows', 'List'), ('grid', '.grid', 'Covers'), ('shelf', '.bookcase', 'Bookshelf')]:
            click(label); expect(page.locator(sel)).to_be_visible()

    @check('Reading sessions: add, over-limit, edit and delete keep progress accurate')
    def _():
        open_book('Dune'); click('Log reading'); field('pages').fill('500'); submit()
        expect(page.locator('.form-error')).to_contain_text('400 pages remain')
        field('pages').fill('100'); field('minutes').fill('60'); submit(); closed()
        expect(page.locator('.book-hero')).to_contain_text('Page 100 of 400 (25%)')
        expect(page.get_by_label('Status')).to_have_value('reading')
        page.locator('.sessions').get_by_role('button', name='Edit').click(); field('pages').fill('40'); submit(); closed()
        expect(page.locator('.book-hero')).to_contain_text('Page 40 of 400 (10%)')
        click('Log reading'); field('pages').fill('20'); submit(); closed()
        page.locator('.sessions li').filter(has_text='20 pages').get_by_role('button', name='Delete').click()
        page.locator('[data-confirm]').click(); closed()
        expect(page.locator('.book-hero')).to_contain_text('Page 40 of 400')

    @check('Finishing the last page offers completion; re-reading restarts progress')
    def _():
        open_book('Dune'); click('Log reading'); field('pages').fill('360'); submit()
        page.locator('[data-confirm]').click(); closed()
        expect(page.get_by_label('Status')).to_have_value('completed')
        page.get_by_label('Status').select_option('rereading')
        expect(page.locator('.book-hero')).to_contain_text('Page 0 of 400')
        assert len(next(b for b in db('books') if b['title'] == 'Dune')['pastFinishes']) == 1

    @check('Reading page: streak, calendar and timer')
    def _():
        go('reading'); expect(page.locator('.stat').first).to_contain_text('1')
        expect(page.locator('.day.read')).to_have_count(1)
        click('Start reading timer'); click('Stop timer and log'); expect(field('minutes')).to_have_value('1')
        page.locator('dialog').get_by_role('button', name='Cancel').click()

    @check('Goals: create, progress, edit, delete')
    def _():
        go('goals'); click('Add goal'); field('target').fill('2'); submit(); closed()
        expect(page.locator('.goal')).to_contain_text('1 of 2')
        page.locator('.goal').get_by_role('button', name='Edit').click(); field('target').fill('1'); submit(); closed()
        expect(page.locator('.goal.done')).to_have_count(1)
        click('Add goal'); field('metric').select_option('pages'); field('period').select_option('custom'); field('target').fill('10'); submit()
        expect(page.locator('.form-error')).to_contain_text('required')
        page.locator('dialog').get_by_role('button', name='Cancel').click()
        assert len(db('goals')) == 1

    @check('Notes and quotes: create, Markdown, search, edit')
    def _():
        go('journal'); click('Add note'); field('title').fill('On fear'); field('body').fill('**Fear** is the mind killer\n\n- one\n- two'); field('tags').fill('wisdom'); submit(); closed()
        expect(page.locator('.md strong')).to_have_text('Fear'); expect(page.locator('.md li')).to_have_count(2)
        click('Add quote'); field('body').fill('العِلْمُ نورٌ'); field('favorite').check(); field('page').fill('12'); submit(); closed()
        page.get_by_role('searchbox').fill('العلم'); expect(page.locator('#main .card')).to_have_count(1)
        page.locator('#main .card').get_by_role('button', name='Edit').click(); field('page').fill('13'); submit(); closed()
        page.get_by_role('searchbox').fill(''); expect(page.locator('#main .card')).to_have_count(2)

    @check('Shelves: create, assign, delete without deleting books')
    def _():
        go('shelves'); click('New shelf'); field('name').fill('Favourites'); submit(); closed()
        open_book('Emma'); click('Edit'); page.locator('dialog [name=shelfIds]').check(); submit(); closed()
        go('shelves'); expect(page.locator('.spine')).to_have_count(1)
        click('Delete'); page.locator('[data-confirm]').click(); closed()
        books = db('books'); assert len(books) == 3 and all(not b['shelfIds'] for b in books)

    @check('Archive hides a book without deleting it')
    def _():
        open_book('Emma'); click('Archive'); go('library'); expect(page.locator('#main')).to_contain_text('Books: 2')
        page.get_by_label('Archived only').check(); expect(page.locator('#main')).to_contain_text('Books: 1')
        page.get_by_role('link', name=__import__('re').compile('Emma')).click(); click('Unarchive')
        go('library'); page.get_by_label('Archived only').uncheck(); expect(page.locator('#main')).to_contain_text('Books: 3')

    @check('A stale edit cannot silently overwrite newer data')
    def _():
        code = page.evaluate("""async () => { const r = await import('./js/database/repo.js'); const b = (await r.loadAll()).books[0];
          await r.save('books', b); try { await r.save('books', b); return 'overwritten'; } catch (e) { return e.code; } }""")
        assert code == 'conflict', code

    @check('Statistics page')
    def _():
        go('stats'); expect(page.locator('.stat').first).to_contain_text('1'); expect(page.locator('.chart')).to_have_count(2)

    state = {}
    @check('Backup (JSON) and CSV export download')
    def _():
        go('settings')
        with page.expect_download() as d: click('Download backup (JSON)')
        state['backup'] = Path(d.value.path()).read_text()
        assert len(json.loads(state['backup'])['data']['books']) == 3
        with page.expect_download() as d: click('Export books (CSV)')
        assert 'مقدمة' in Path(d.value.path()).read_text(encoding='utf-8-sig')

    def upload(text):
        go('settings'); page.locator('#restore-file').set_input_files({'name': 'b.json', 'mimeType': 'application/json', 'buffer': text.encode()})

    @check('Invalid imports are rejected and change nothing')
    def _():
        before = db('books')
        for text, msg in [('{bad', 'not readable'), ('{"x":1}', 'not a Hearth'), (state['backup'].replace('Emma', 'Emmo'), 'damaged')]:
            upload(text); expect(page.locator('#main .form-error')).to_contain_text(msg); closed()
        assert db('books') == before

    @check('Restore: replace after data loss, then undo')
    def _():
        open_book('Emma'); click('Delete'); page.locator('[data-confirm]').click(); closed(); assert len(db('books')) == 2
        upload(state['backup']); field('mode').select_option('replace'); submit(); closed(); assert len(db('books')) == 3
        go('settings'); click('Undo last restore'); page.locator('[data-confirm]').click(); closed()
        page.wait_for_timeout(300); assert len(db('books')) == 2

    @check('Restore: merge adds only missing records')
    def _():
        assert len(db('books')) == 2  # the undo above left Emma deleted
        upload(state['backup']); submit(); closed(); assert sorted(b['title'] for b in db('books')).count('Emma') == 1 and len(db('books')) == 3

    @check('A failed transaction rolls back completely')
    def _():
        n = page.evaluate("""async () => { const r = await import('./js/database/repo.js'); const d = await r.loadAll(); const n = d.books.length;
          const dup = d.books[0]; try { await r.importData({ ...d, books: [dup, dup] }, 'replace'); } catch {} return [n, (await r.loadAll()).books.length]; }""")
        assert n[0] == n[1], n
        errors[:] = [e for e in errors if 'ConstraintError' not in e]

    @check('Data health check and repair')
    def _():
        page.evaluate("""() => new Promise(res => { const q = indexedDB.open('hearth-library'); q.onsuccess = () => { const tx = q.result.transaction('sessions', 'readwrite');
          tx.objectStore('sessions').put({ id: 'orphan', bookId: 'gone', date: '2026-01-01', pages: 1, minutes: 0, note: '', cycle: 1, rev: 1, createdAt: 1, updatedAt: 1 }); tx.oncomplete = () => { q.result.close(); res(); }; }; })""")
        go('settings'); click('Check library'); expect(page.locator('#main')).to_contain_text('Broken links: 1')
        click('Repair links'); page.wait_for_timeout(300); click('Check library'); expect(page.locator('#main')).to_contain_text('No problems found')

    @check('Migrations: upgrade keeps data; a failing migration leaves the old version intact')
    def _():
        out = page.evaluate("""async () => { const m = await import('./js/database/db.js');
          let db = await m.openDB('mig', m.MIGRATIONS);
          await m.transaction(db, ['books'], 'readwrite', s => { s('books').put({ id: 'keep' }); }); db.close();
          const bad = [...m.MIGRATIONS, d => { d.createObjectStore('half'); throw new Error('boom'); }];
          const failed = await m.openDB('mig', bad).then(() => false, () => true);
          db = await m.openDB('mig', m.MIGRATIONS); const v1 = [db.version, db.objectStoreNames.contains('half')]; db.close();
          db = await m.openDB('mig', [...m.MIGRATIONS, d => d.createObjectStore('extra')]);
          const rows = await m.transaction(db, ['books'], 'readonly', s => m.wrap(s('books').getAll())); const v2 = db.version; db.close();
          return { failed, v1, v2, rows: rows.length }; }""")
        assert out == {'failed': True, 'v1': [1, False], 'v2': 2, 'rows': 1}, out

    @check('Data survives a reload')
    def _():
        page.reload(); page.wait_for_selector('html[data-ready]'); assert len(db('books')) == 3

    @check('Arabic interface, RTL, light theme, no horizontal overflow on a 360px phone')
    def _():
        go('settings'); page.get_by_label('Theme').select_option('light'); page.wait_for_timeout(200)
        page.get_by_label('Interface language').select_option('ar')
        expect(page.locator('html')).to_have_attribute('dir', 'rtl'); expect(page.locator('h1')).to_have_text('الإعدادات')
        page.set_viewport_size({'width': 360, 'height': 740})
        for r in ['home', 'library', 'shelves', 'reading', 'journal', 'goals', 'stats', 'settings', 'more']:
            go(r)
            w = page.evaluate('document.documentElement.scrollWidth'); assert w <= 360, f'{r} overflows: {w}'
            page.screenshot(path=str(SHOTS / f'ar-{r}.png'))
        go('library'); page.get_by_role('button', name='أضف كتابًا').click()
        assert page.evaluate("(() => { const d = document.querySelector('dialog'); return d.scrollWidth <= d.clientWidth })()")
        page.screenshot(path=str(SHOTS / 'ar-form.png')); page.keyboard.press('Escape'); closed()

    @check('English dark screenshots, phone and desktop, no overflow')
    def _():
        go('settings'); page.get_by_label('السمة').select_option('dark'); page.wait_for_timeout(200)
        page.get_by_label('لغة الواجهة').select_option('en'); expect(page.locator('html')).to_have_attribute('dir', 'ltr')
        for size, tag in [((390, 844), 'phone'), ((1280, 900), 'desk')]:
            page.set_viewport_size({'width': size[0], 'height': size[1]})
            for r in ['home', 'library', 'reading', 'stats']:
                go(r); assert page.evaluate('document.documentElement.scrollWidth') <= size[0]
                page.screenshot(path=str(SHOTS / f'{tag}-{r}.png'))

    @check('Keyboard: skip link and Escape closes dialogs')
    def _():
        page.reload(); page.wait_for_selector('html[data-ready]'); go('library')
        page.locator('.skip').focus(); page.keyboard.press('Enter'); assert page.evaluate('document.activeElement.id') == 'main'
        page.locator('#main').get_by_role('button', name='Add book').focus(); page.keyboard.press('Enter'); expect(page.locator('dialog')).to_have_count(1)
        page.keyboard.press('Escape'); closed()

    @check('PWA: Chromium reports no manifest or installability errors')
    def _():
        cdp = ctx.new_cdp_session(page)
        assert not cdp.send('Page.getAppManifest')['errors']
        errs = [e for e in cdp.send('Page.getInstallabilityErrors')['installabilityErrors'] if e['errorId'] != 'in-incognito']
        assert not errs, errs

    @check('Offline launch, navigation and writing')
    def _():
        page.evaluate('navigator.serviceWorker.ready.then(() => 1)'); page.reload(); page.wait_for_selector('html[data-ready]')
        ctx.set_offline(True)
        try:
            page.goto(f'http://localhost:{PORT}/'); page.wait_for_selector('html[data-ready]')
            add_book('Written offline'); closed(); go('stats'); expect(page.locator('h1')).to_have_text('Year in review')
            assert len(db('books')) == 4
        finally: ctx.set_offline(False)

    @check('Service worker update is offered, applied, and keeps data')
    def _():
        f = ROOT / 'css/base.css'; f.write_text(f.read_text() + '\n/* v2 */\n')
        subprocess.run([sys.executable, str(ROOT / 'tools/build.py')], check=True, stdout=subprocess.DEVNULL)
        page.evaluate('navigator.serviceWorker.getRegistration().then(r => r.update()).then(() => 1)')
        with page.expect_navigation(): page.get_by_role('button', name='Update now').click()
        page.wait_for_selector('html[data-ready]'); assert len(db('books')) == 4
        assert 'v2' in page.evaluate("fetch('css/base.css').then(r => r.text())")
        assert len(page.evaluate('caches.keys()')) == 1

    browser.close()
server.terminate()

for name, status, detail in results: print(f'{status}  {name}' + (f'\n      {detail}' if detail else ''))
passed = sum(s == 'PASS' for _, s, _ in results)
print(f'\n{passed}/{len(results)} passed. Unexpected console errors: {len(errors)}')
for e in errors[:10]: print('  ', e)
print('Screenshots:', SHOTS)
sys.exit(0 if passed == len(results) and not errors else 1)
