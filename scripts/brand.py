"""Draws the app icon and launch marks: a voice, wrapped into a ring. Run: python3 scripts/brand.py (needs Pillow)."""
import math, os
from PIL import Image, ImageDraw
OUT = os.path.join(os.path.dirname(__file__), "..", "native", "assets")

def ring(size, ink, accent, background=None, scale=1.0):
    k = 4; S = size * k
    im = Image.new("RGBA", (S, S), background or (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    n, inner, width = 48, S * .20 * scale, S * .0125 * scale
    for i in range(n):
        a = 2 * math.pi * i / n - math.pi / 2; t = i / n
        # Speech-like: two phrases and a breath. The accent is the part being spoken.
        env = abs(math.sin(t * math.pi * 2)) ** .8 * (.55 + .45 * math.sin(i * 2.3) * math.cos(i * .9))
        r1 = inner + S * scale * (.022 + .15 * max(0, env))
        c = accent if t < .27 else ink
        x0, y0, x1, y1 = (S/2 + math.cos(a)*inner, S/2 + math.sin(a)*inner, S/2 + math.cos(a)*r1, S/2 + math.sin(a)*r1)
        d.line((x0, y0, x1, y1), fill=c, width=int(width * 2))
        for x, y in ((x0, y0), (x1, y1)): d.ellipse((x-width, y-width, x+width, y+width), fill=c)
    return im.resize((size, size), Image.LANCZOS)

os.makedirs(OUT, exist_ok=True)
ring(1024, "#EDEAE3", "#C9A15A", "#1B1D1C", 1.12).convert("RGB").save(f"{OUT}/icon.png")
ring(600, "#1F2322", "#47614F", scale=1.35).save(f"{OUT}/splash.png")
ring(600, "#EDEAE3", "#C9A15A", scale=1.35).save(f"{OUT}/splash-dark.png")
