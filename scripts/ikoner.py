"""Ritar appikonerna icon-192.png och icon-512.png (kör: python scripts/ikoner.py).

Ikonen: en kart i fart sedd snett framifrån, med fartstreck och turbolåga, mot en solnedgång.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

MAPP = Path(__file__).resolve().parent.parent
S = 1024


def blanda(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def rita():
    img = Image.new("RGB", (S, S))
    d = ImageDraw.Draw(img)
    for y in range(S):
        d.line([(0, y), (S, y)], fill=blanda((40, 20, 80), (255, 120, 80), (y / S) ** 1.5))
    # väg i perspektiv
    d.polygon([(380, 560), (644, 560), (1024, 1024), (0, 1024)], fill=(60, 62, 70))
    for i in range(6):
        y0 = 580 + i * i * 14
        d.polygon([(506, y0), (518, y0), (522 + i * 4, y0 + 20 + i * 8), (502 - i * 4, y0 + 20 + i * 8)], fill=(250, 240, 220))
    # fartstreck
    for x, y, l in ((120, 300, 260), (90, 420, 200), (760, 330, 220), (800, 450, 180)):
        d.line([(x, y), (x + l, y + 10)], fill=(255, 255, 255), width=10)
    # turbolåga (glöd)
    glod = Image.new("L", (S, S), 0)
    ImageDraw.Draw(glod).ellipse([380, 760, 644, 960], fill=220)
    glod = glod.filter(ImageFilter.GaussianBlur(50))
    img.paste((255, 170, 60), (0, 0), glod)
    d = ImageDraw.Draw(img)
    # karten framifrån: kaross, vinge, hjul, hjälm
    d.rounded_rectangle([220, 700, 330, 860], 30, fill=(25, 25, 30))
    d.rounded_rectangle([694, 700, 804, 860], 30, fill=(25, 25, 30))
    d.polygon([(330, 820), (400, 600), (624, 600), (694, 820)], fill=(255, 61, 110))
    d.rounded_rectangle([250, 800, 774, 850], 20, fill=(255, 177, 61))
    d.ellipse([420, 430, 604, 620], fill=(255, 106, 31))
    d.chord([440, 480, 584, 600], 200, 340, fill=(20, 20, 30))
    d.polygon([(440, 470), (470, 380), (500, 455)], fill=(255, 106, 31))
    d.polygon([(584, 470), (554, 380), (524, 455)], fill=(255, 106, 31))
    return img


stor = rita()
for st in (192, 512):
    stor.resize((st, st), Image.LANCZOS).save(MAPP / f"icon-{st}.png")
print("Klart")
