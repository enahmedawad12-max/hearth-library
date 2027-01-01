# Backup policy
- File: `{app, format: 1, exportedAt, checksum (SHA-256 of data), data}`. Contains books (with covers), shelves, sessions, notes, goals.
  Settings are not included. Files are not encrypted.
- Restore validates every record and reference before writing anything, then writes in one transaction.
- Before each restore, the current library is snapshotted inside the browser (one level of undo). It is not a substitute for a downloaded backup.
- The checksum detects accidental damage; a hand-edited file will be refused.
- A reminder appears when there are unsaved changes and the last backup is older than the chosen interval.
- "Last backup" records that a download was started; check the file exists in your Downloads.
