# Test report

Run in the build environment: Node v22.24.0, headless Chromium via Playwright, desktop Linux. Phone sizes are emulated windows, not real devices.

## Unit tests (node --test)
```
✔ dates: validation, leap years, period boundaries (2.184112ms)
✔ search folds Arabic variants, harakat, digits and Latin accents (0.684988ms)
✔ book validation rejects bad input (0.871308ms)
✔ ISBN and duplicates (1.792093ms)
✔ progress follows session edits and clamps (0.509393ms)
✔ re-reading starts a new cycle and keeps the earlier finish (0.461919ms)
✔ streaks survive until a full day is missed (0.258017ms)
✔ goals count only their own period (0.547193ms)
✔ backup round-trips and rejects damaged files (15.664434ms)
✔ CSV escapes quotes and neutralises formulas (0.648472ms)
✔ every literal translation key exists in both languages (1.476375ms)
✔ theme text colours meet WCAG AA contrast (0.92056ms)
ℹ tests 12
ℹ suites 0
ℹ pass 12
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 90.947098
```
## Browser tests (tests/e2e.py)
```
PASS  Add books, with validation messages
PASS  Duplicate detection asks before adding
PASS  Edit a book
PASS  A finish date on an unfinished book is refused, not silently dropped
PASS  Layout: placeholder covers stay small in list view on desktop
PASS  Cover upload is resized and stored
PASS  Stored text is never interpreted as HTML
PASS  Search (Arabic without hamza, English) and filters, sorting, views
PASS  Reading sessions: add, over-limit, edit and delete keep progress accurate
PASS  Finishing the last page offers completion; re-reading restarts progress
PASS  Reading page: streak, calendar and timer
PASS  Goals: create, progress, edit, delete
PASS  Notes and quotes: create, Markdown, search, edit
PASS  Shelves: create, assign, delete without deleting books
PASS  Archive hides a book without deleting it
PASS  A stale edit cannot silently overwrite newer data
PASS  Statistics page
PASS  Backup (JSON) and CSV export download
PASS  Invalid imports are rejected and change nothing
PASS  Restore: replace after data loss, then undo
PASS  Restore: merge adds only missing records
PASS  A failed transaction rolls back completely
PASS  Data health check and repair
PASS  Migrations: upgrade keeps data; a failing migration leaves the old version intact
PASS  Data survives a reload
PASS  Arabic interface, RTL, light theme, no horizontal overflow on a 360px phone
PASS  English dark screenshots, phone and desktop, no overflow
PASS  Keyboard: skip link and Escape closes dialogs
PASS  PWA: Chromium reports no manifest or installability errors
PASS  Offline launch, navigation and writing
PASS  Service worker update is offered, applied, and keeps data

31/31 passed. Unexpected console errors: 0
```
## Found by testing and review, then fixed
- Placeholder covers were oversized in list view.
- The phone search box was squeezed.
- A finish date entered for an unfinished book was silently discarded.

Screenshots were reviewed by eye for a subset of screens. Installability was checked with Chromium's own report; actual installation on Android was not performed.
