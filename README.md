# Hearth Library
An offline-first personal library and reading journal, in English and Arabic. No accounts, servers, frameworks or CDNs.

## Run it
It must be served over **https** or **localhost**. Opening `index.html` as a file does not work.

On a computer:

    python3 tools/serve.py          # then open http://localhost:8000

## Install on Android
1. Upload the contents of `HEARTH_LIBRARY/` to any static https host (GitHub Pages, Netlify, Cloudflare Pages).
2. Open the address in Chrome, then choose menu > "Install app" or "Add to Home screen".
3. Open it once while online. After that it works offline.

Your books are stored on your device, not on the host. A different address (or localhost port) is a separate, empty library,
so pick your final address before entering books, or move with backup and restore.

## Back up and restore
- **Back up:** Settings > Download backup (JSON). Keep a copy off the device.
- **Restore:** Settings > Restore from backup > choose the file > Merge (adds missing records) or Replace.
- **Undo:** Settings > Undo last restore.
- **CSV:** exports the book list for spreadsheets. It cannot be restored from.

Offline use does **not** guarantee your data is kept forever. Clearing site data or losing the device deletes it.

## Develop
    python3 tools/build.py          # after ANY change to app files (updates sw.js)
    node --test tests/unit.test.mjs # Node 20+
    python3 tests/e2e.py            # pip install playwright && playwright install chromium
    python3 tools/build.py --zip    # package a release

See `documentation/` for design, database, backup policy, features, test report and limitations.
