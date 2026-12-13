"""Draw English, Sinhala and Tamil text with correct shaping, mixing fonts per script."""
import os
from functools import lru_cache

from PIL import ImageDraw, ImageFont

FONT_DIR = os.path.join(os.path.dirname(__file__), "fonts")
FILES = {"la": "NotoSans-Bold.ttf", "la_heavy": "NotoSans-ExtraBold.ttf", "si": "NotoSansSinhala-Bold.ttf", "ta": "NotoSansTamil-Bold.ttf"}


@lru_cache(maxsize=64)
def font(script: str, size: int, heavy: bool = False) -> ImageFont.FreeTypeFont:
    key = "la_heavy" if heavy and script == "la" else script
    return ImageFont.truetype(os.path.join(FONT_DIR, FILES[key]), size, layout_engine=ImageFont.Layout.RAQM)


def script_of(ch: str) -> str | None:
    o = ord(ch)
    if 0x0D80 <= o <= 0x0DFF:
        return "si"
    if 0x0B80 <= o <= 0x0BFF:
        return "ta"
    if o < 0x250 or ch.isalnum():
        return "la"  # Latin letters, digits, spaces and punctuation: the Sinhala and Tamil fonts lack these
    return None  # joiners and other marks stay with the surrounding script


def runs(text: str) -> list[tuple[str, str]]:
    out: list[list[str]] = []
    for ch in text:
        sc = script_of(ch)
        if not out:
            out.append([sc or "la", ch])
        elif sc is None or sc == out[-1][0]:
            out[-1][1] += ch
        else:
            out.append([sc, ch])
    return [(s, t) for s, t in out]


def width(text: str, size: int, heavy=False) -> float:
    return sum(font(s, size, heavy).getlength(t) for s, t in runs(text))


def draw(d: ImageDraw.ImageDraw, x: float, baseline: float, text: str, size: int, fill, heavy=False, stroke=0, stroke_fill=None):
    for s, t in runs(text):
        f = font(s, size, heavy)
        d.text((x, baseline), t, font=f, fill=fill, anchor="ls", stroke_width=stroke, stroke_fill=stroke_fill)
        x += f.getlength(t)
    return x


def wrap(words: list[str], size: int, max_w: float) -> list[list[str]]:
    lines, cur = [], []
    space = width(" ", size)
    for w in words:
        trial = sum(width(x, size) for x in cur + [w]) + space * len(cur)
        if cur and trial > max_w:
            lines.append(cur)
            cur = [w]
        else:
            cur.append(w)
    if cur:
        lines.append(cur)
    return lines
