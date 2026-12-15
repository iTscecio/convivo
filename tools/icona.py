"""Icona di Convivo: «Casetta 3D di carta» (scelta da Alessio il 15/12/2026).
Casetta isometrica crema con tetto corallo e finestra ambra, su blu notte, con ombra e grana di carta.
Rigenera tutte le misure in public/icons: python3 tools/icona.py"""
import pathlib
from playwright.sync_api import sync_playwright

OUT = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'icons'
BG = '#14213D'
DISEGNO = r'''
  <defs><filter id="sc" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="2" stdDeviation="1.6" flood-color="#05080F" flood-opacity="0.6"/></filter><filter id="gc"><feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2" seed="4" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .028 0" result="g"/><feComposite in="g" in2="SourceGraphic" operator="in" result="gi"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="gi"/></feMerge></filter></defs>
  <rect width="64" height="64" rx="14" fill="#14213D"/>
  <g filter="url(#sc)"><g filter="url(#gc)">
  <path d="M32 54 15 44V30l17 10z" fill="#F4E9D8"/><path d="M32 54l17-10V30L32 40z" fill="#D8C8AE"/>
  <path d="M32 40 15 30l10-14 17 10z" fill="#F07A5E"/><path d="M32 40l17-10-7-4-17 10z" fill="#D65F45"/></g></g>
  <path d="M38 47l6-3.5v-6l-6 3.5z" fill="#F6C86E"/>'''

def svg(px, rx=14, scala=1.0):
    corpo = DISEGNO.replace('<rect width="64" height="64" rx="14" fill="#14213D"/>', '')
    if scala != 1.0:
        t = 32 * (1 - scala)
        corpo = f'<g transform="translate({t} {t}) scale({scala})">{corpo}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="{px}" height="{px}"><rect width="64" height="64" rx="{rx}" fill="{BG}"/>{corpo}</svg>'

if __name__ == '__main__':
    lavori = [  # file, pixel, angoli arrotondati, scala del disegno
        ('icon-192.png', 192, 14, 1.0), ('icon-512.png', 512, 14, 1.0),
        ('favicon-32.png', 32, 12, 1.15), ('favicon-48.png', 48, 12, 1.1),
        ('apple-touch-icon.png', 180, 0, 1.0),       # iPhone arrotonda da solo
        ('icon-maskable-512.png', 512, 0, 0.84),     # Android ritaglia: margine di sicurezza
    ]
    with sync_playwright() as p:
        b = p.chromium.launch()
        for f, px, rx, sc in lavori:
            pg = b.new_page(viewport={'width': px, 'height': px})
            pg.set_content(f'<style>html,body{{margin:0;background:transparent}}svg{{display:block}}</style>{svg(px, rx, sc)}')
            pg.wait_for_timeout(150)
            pg.screenshot(path=str(OUT / f), omit_background=True)
            pg.close()
    (OUT / 'icon.svg').write_text(svg(512))
    print('icone rigenerate in', OUT)
