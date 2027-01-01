# Database: IndexedDB `hearth-library`, version 1
| Store | Key | Indexes |
|---|---|---|
| books | id | status, updatedAt, isbn, shelfIds (multi), tags (multi) |
| shelves | id | name |
| sessions | id | bookId, date |
| entries (notes, quotes) | id | bookId, kind, tags (multi) |
| goals | id | |
| meta (settings, backup dates, restore snapshot, quarantine, timer) | key | |

Field lists are defined by the `clean*` functions.

## Migrations
Append a function to `MIGRATIONS` in `js/database/db.js`; never edit a released one. An upgrade runs in one transaction,
so a failure leaves the old version and data as they were. Migrations may not await anything except IndexedDB requests.
Update the validators and backup `FORMAT` too if record shapes change, and keep accepting older backups.

## Deletion rules
Book: its sessions are deleted, its notes become independent. Shelf: removed from books; books remain.
