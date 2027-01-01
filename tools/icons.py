"""Draws the app icons: three books on a shelf under a warm glow."""
from PIL import Image, ImageDraw
from pathlib import Path
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'icons'

def icon(size, scale):
    s = 1024
    img = Image.new('RGB', (s, s), '#1d130d')
    d = ImageDraw.Draw(img)
    def box(x0, y0, x1, y1, fill):
        p = lambda v: s / 2 + (v - s / 2) * scale
        d.rounded_rectangle([p(x0), p(y0), p(x1), p(y1)], radius=14 * scale, fill=fill)
    for x, top, width, color in [(240, 280, 150, '#6d2e2a'), (405, 200, 170, '#24483a'), (590, 330, 140, '#283c5c')]:
        box(x, top, x + width, 760, color)
        for y in (top + 55, 670):
            box(x, y, x + width, y + 22, '#d6ad5c')
    box(160, 760, 864, 820, '#8d5f36')
    img.resize((size, size), Image.LANCZOS).save(OUT / NAME)

for NAME, size, scale in [('icon-192.png', 192, 1.12), ('icon-512.png', 512, 1.12), ('maskable-512.png', 512, .82), ('apple-touch-icon.png', 180, 1.0)]:
    icon(size, scale)
