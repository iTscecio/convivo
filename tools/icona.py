"""Disegna l'icona di Convivo (sempre scura) e, con --png, rigenera i file in public/icons.
Uso: python3 tools/icona.py <variante> [--png]"""
import math, sys, pathlib

BG, ARC, HOUSE = '#12262D', '#93D2E6', '#E9B949'
HOUSE_PATH = 'M23.5 34.5 32 27l8.5 7.5V42a1.5 1.5 0 0 1-1.5 1.5H25a1.5 1.5 0 0 1-1.5-1.5z'
HC = (32, 35.25)  # centro della casetta

VARIANTI = {
    'attuale':    dict(r=21, sw=5.5, gap=50, hs=1.0,  hx=0,   hy=0),
    'ridotta':    dict(r=16, sw=4.5, gap=50, hs=0.8,  hx=0,   hy=0),
    'sottile':    dict(r=17, sw=3.5, gap=50, hs=0.85, hx=0,   hy=0),
    'aperta':     dict(r=16, sw=4.5, gap=65, hs=0.85, hx=2.5, hy=0),
    'casa-fuori': dict(r=15, sw=4.5, gap=55, hs=0.8,  hx=10,  hy=-1),
    'compatta':   dict(r=14, sw=5,   gap=45, hs=0.62, hx=0,   hy=0),
    'bilanciata': dict(r=18, sw=4,   gap=50, hs=0.9,  hx=0,   hy=0),
}

def mark(v, cx=32, cy=32):
    a = math.radians(v['gap'])
    x, y1, y2 = cx + v['r'] * math.cos(a), cy - v['r'] * math.sin(a), cy + v['r'] * math.sin(a)
    arc = f'<path d="M{x:.2f} {y1:.2f}A{v["r"]} {v["r"]} 0 1 0 {x:.2f} {y2:.2f}" fill="none" stroke="{ARC}" stroke-width="{v["sw"]}" stroke-linecap="round"/>'
    s, (hcx, hcy) = v['hs'], HC
    tx, ty = cx - hcx * s + v['hx'], cy - hcy * s + 3.25 * s + v['hy']
    house = f'<path transform="translate({tx:.2f} {ty:.2f}) scale({s})" d="{HOUSE_PATH}" fill="{HOUSE}" stroke="{HOUSE}" stroke-width="3" stroke-linejoin="round"/>'
    return arc + house

def svg(v, size=512, maskable=False, rx=0):
    inner = mark(v)
    if maskable:
        inner = f'<g transform="translate(6.4 6.4) scale(.8)">{inner}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="{size}" height="{size}"><rect width="64" height="64" rx="{rx}" fill="{BG}"/>{inner}</svg>'

def write_pngs(name):
    from playwright.sync_api import sync_playwright
    v = VARIANTI[name]
    out = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'icons'
    (out / 'icon.svg').write_text(svg(v))
    (out / 'icon-maskable.svg').write_text(svg(v, maskable=True))
    (out / 'favicon.svg').write_text(svg(v, 64, rx=14))
    jobs = [('icon-192.png', 192, False, 0), ('icon-512.png', 512, False, 0), ('icon-maskable-512.png', 512, True, 0),
            ('apple-touch-icon.png', 180, False, 0), ('favicon-32.png', 32, False, 7), ('favicon-48.png', 48, False, 10)]
    with sync_playwright() as p:
        b = p.chromium.launch()
        for f, px, m, rx in jobs:
            pg = b.new_page(viewport={'width': px, 'height': px})
            pg.set_content(f'<style>html,body{{margin:0;background:transparent}}svg{{display:block}}</style>{svg(v, px, m, rx)}')
            pg.screenshot(path=str(out / f), omit_background=True)
            pg.close()
    print('icone rigenerate:', name)

if __name__ == '__main__':
    name = sys.argv[1] if len(sys.argv) > 1 else 'attuale'
    if '--png' in sys.argv: write_pngs(name)
    else: print(svg(VARIANTI[name]))
