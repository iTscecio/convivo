"""Icone di Convivo a partire da tools/icona-sorgente.png (l'immagine scelta da Alessio, 14/12/2026).
Toglie lo sfondo esterno al bordo azzurro (bordo compreso resta) e rigenera public/icons.
Uso: python3 tools/icone.py"""
import pathlib
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'icons'
DARK = (13, 17, 23)  # colore dell'interno, per i fondi pieni (iPhone e maskable)

def ritaglia() -> Image.Image:
    a = np.array(Image.open(ROOT / 'tools' / 'icona-sorgente.png').convert('RGB')).astype(float)
    b = a[:, :, 2]
    lab, _ = ndimage.label(b < 150)          # tutto ciò che non è il bordo azzurro
    fuori = lab == lab[0, 0]                 # ...ed è collegato all'angolo = sfondo esterno
    alpha = np.ones(b.shape)
    alpha[fuori] = np.clip((b[fuori] - 60) / 140, 0, 1)   # bordo morbido
    a[fuori & (alpha > 0)] = (88, 200, 241)
    img = Image.fromarray(np.dstack([a, alpha * 255]).astype(np.uint8))
    ys, xs = np.where(alpha > 0.02)
    img = img.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    s = max(img.size)
    sq = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    sq.paste(img, ((s - img.width) // 2, (s - img.height) // 2))
    return sq

def posa(icona: Image.Image, px: int, scala: float, fondo=None) -> Image.Image:
    c = Image.new('RGBA', (px, px), (*fondo, 255) if fondo else (0, 0, 0, 0))
    n = round(px * scala)
    c.alpha_composite(icona.resize((n, n), Image.LANCZOS), ((px - n) // 2, (px - n) // 2))
    return c if fondo is None else c.convert('RGB')

if __name__ == '__main__':
    ic = ritaglia()
    for f, px, scala, fondo in [
        ('icon-192.png', 192, 0.96, None), ('icon-512.png', 512, 0.96, None),
        ('favicon-32.png', 32, 1.0, None), ('favicon-48.png', 48, 1.0, None),
        ('apple-touch-icon.png', 180, 0.9, DARK),        # iPhone non accetta trasparenze
        ('icon-maskable-512.png', 512, 0.78, DARK),      # Android ritaglia: margine di sicurezza
    ]:
        posa(ic, px, scala, fondo).save(OUT / f)
    print('icone rigenerate in', OUT)
