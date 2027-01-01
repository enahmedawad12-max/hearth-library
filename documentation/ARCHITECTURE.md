# Architecture
- `js/core`: dates, search text folding, translations, DOM builder, Markdown, in-memory state.
- `js/database`: `db.js` (open, migrations, transactions), `repo.js` (all reads and writes).
- `js/*/model.js`, `reading/stats.js`, `goals/progress.js`: pure validation and calculations, testable in Node.
- `js/*/view(s).js`: screens. `js/ui`: dialogs, forms, icons. `js/app.js`: hash router and startup.

## Decisions
- Progress, streaks, goals and statistics are **derived** from sessions and books, never stored, so edits cannot leave them stale.
- The same validators check form input and imported backups.
- Stored text reaches the page only as text nodes; a Content Security Policy blocks inline and remote scripts.
- Records carry a revision number; a save based on an old revision is refused.
- A re-read increments the book's `cycle`; earlier sessions stay in history.
- Service worker: cache-first app shell, versioned by content hash; a new version waits for "Update now".

## Edge cases handled
Leap years and DST (date-only strings), Arabic-Indic digits, re-reading, deleting books with notes, two open tabs,
full storage, failed migrations, damaged or newer backups, spreadsheet formula injection.
