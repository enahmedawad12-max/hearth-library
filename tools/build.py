"""Regenerates sw.js (asset list + content hash). Add --zip to package the release."""
import hashlib, json, sys, zipfile
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent

assets = ['index.html', 'manifest.json'] + sorted(
    p.relative_to(ROOT).as_posix() for d in ('css', 'js', 'assets') for p in (ROOT / d).rglob('*')
    if p.suffix in {'.css', '.js', '.png', '.woff'})
digest = hashlib.sha256()
for a in assets:
    digest.update(a.encode()); digest.update((ROOT / a).read_bytes())
template = (ROOT / 'tools/sw.template.js').read_text()
digest.update(template.encode())
(ROOT / 'sw.js').write_text(template.replace('__VERSION__', digest.hexdigest()[:12]).replace('__ASSETS__', json.dumps(['./' + a for a in assets])))
print('sw.js:', len(assets), 'assets, version', digest.hexdigest()[:12])

if '--zip' in sys.argv:
    out = ROOT.parent / 'HEARTH_LIBRARY_COMPLETE.zip'
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for p in sorted(ROOT.rglob('*')):
            if p.is_file() and '__pycache__' not in p.parts:
                z.write(p, Path('HEARTH_LIBRARY') / p.relative_to(ROOT))
    print(out)
