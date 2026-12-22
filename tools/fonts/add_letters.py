"""Adds the letters Arabic names are written with in English (ḥ ṣ ṭ ḍ ẓ, ʿ, ʾ) and ✓ to the app's two interface fonts.

Without them one missing letter sent a whole label to the system font. Dotted letters are the font's own letter
with its own dot below. The half rings and the tick are drawn at the font's own stroke. Neither font reserves its
name in its licence (SIL OFL 1.1), so the changed files keep it.

Run from the repo root with fontTools installed; running it twice changes nothing:
    python3 tools/fonts/add_letters.py mobile/assets/fonts/InstrumentSans-*.ttf mobile/assets/fonts/BricolageGrotesque-Bold.ttf
Then keep BRAND_GAP in mobile/src/theme/type.ts in step (mobile/src/theme/__tests__/fontLetters.test.ts checks it).
"""
import copy
import math
import sys

from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

DOTTED = {"Ḥ": "H", "ḥ": "h", "Ṣ": "S", "ṣ": "s", "Ṭ": "T", "ṭ": "t", "Ḍ": "D", "ḍ": "d", "Ẓ": "Z", "ẓ": "z"}
# The same mark under another code: turned comma, apostrophe letter, hyphen, non-breaking hyphen.
SAME = {0x02BB: 0x2018, 0x02BC: 0x2019, 0x2010: 0x002D, 0x2011: 0x002D}
GAP_BELOW = 75


def add(font, name, code, glyph, advance):
    order = font.getGlyphOrder()
    if name not in order:
        font.setGlyphOrder(order + [name])
    font["glyf"][name] = glyph
    glyph.recalcBounds(font["glyf"])
    font["hmtx"][name] = (advance, getattr(glyph, "xMin", 0))
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap[code] = name


def half_ring(radius, stroke, top, opens_right):
    """A half circle band, as one closed outline of quadratic curves."""
    pen = TTGlyphPen(None)
    side, inner, cy = 40, radius - stroke, top - radius
    cx = side + radius if opens_right else side
    sign = -1 if opens_right else 1

    def at(r, degrees):
        a = math.radians(degrees)
        return (round(cx + sign * r * math.cos(a)), round(cy + r * math.sin(a)))

    def arc(r, start, step):
        for i in range(4):
            middle = start + step * (i + 0.5)
            pen.qCurveTo(at(r / math.cos(math.radians(step / 2)), middle), at(r, start + step * (i + 1)))

    pen.moveTo(at(radius, 90))
    arc(radius, 90, -45)
    pen.lineTo(at(inner, -90))
    arc(inner, -90, 45)
    pen.closePath()
    return pen.glyph(), radius + 2 * side


def tick(stroke, cap):
    """A tick as one outline: a short stroke down, a long one up."""
    pen = TTGlyphPen(None)
    side, d = 50, stroke / math.sqrt(2)
    low, high = 40, cap * 0.86
    ax, ay = side + d, low + 2 * d + cap * 0.26
    bx = ax + (ay - low - d)
    cx = bx + (high - low - d)
    points = [(ax, ay), (ax - d, ay - d), (bx, low), (cx + d, high - d), (cx, high), (bx, low + 2 * d)]
    pen.moveTo(tuple(map(round, points[0])))
    for p in points[1:]:
        pen.lineTo(tuple(map(round, p)))
    pen.closePath()
    return pen.glyph(), round(cx + d + side)


def kern_like(font, new, base):
    """Spaces a new letter as its base letter is spaced: same kerning classes, same single pairs."""
    if "GPOS" not in font:
        return
    for lookup in font["GPOS"].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            sub = getattr(sub, "ExtSubTable", sub)
            if sub.LookupType != 2:
                continue
            if sub.Format == 2:
                if base in sub.Coverage.glyphs and new not in sub.Coverage.glyphs:
                    sub.Coverage.glyphs.append(new)
                for classes in (sub.ClassDef1.classDefs, sub.ClassDef2.classDefs):
                    if base in classes:
                        classes[new] = classes[base]
            else:
                sets = dict(zip(sub.Coverage.glyphs, sub.PairSet))
                for pairs in sub.PairSet:
                    seconds = {r.SecondGlyph for r in pairs.PairValueRecord}
                    if base in seconds and new not in seconds:
                        record = copy.deepcopy(next(r for r in pairs.PairValueRecord if r.SecondGlyph == base))
                        record.SecondGlyph = new
                        pairs.PairValueRecord.append(record)
                if base in sets and new not in sets:
                    sets[new] = copy.deepcopy(sets[base])
                order = sorted(sets, key=font.getGlyphID)
                sub.Coverage.glyphs, sub.PairSet = order, [sets[g] for g in order]
                sub.PairSetCount = len(order)
                for pairs in sub.PairSet:
                    pairs.PairValueRecord.sort(key=lambda r: font.getGlyphID(r.SecondGlyph))
                    pairs.PairValueCount = len(pairs.PairValueRecord)


def extend(path):
    font = TTFont(path)
    cmap, glyf = font.getBestCmap(), font["glyf"]
    todo = [c for c in [*DOTTED, "ʿ", "ʾ", "✓"] if ord(c) not in cmap]
    dot = cmap[0x02D9]
    box = glyf[dot]
    size, cap = box.xMax - box.xMin, font["OS/2"].sCapHeight
    for letter in todo:
        if letter in DOTTED:
            base = cmap[ord(DOTTED[letter])]
            b = glyf[base]
            pen = TTGlyphPen(font.getGlyphSet())
            pen.addComponent(base, (1, 0, 0, 1, 0, 0))
            centre = (b.xMin + b.xMax) / 2
            pen.addComponent(dot, (1, 0, 0, 1, round(centre - (box.xMin + box.xMax) / 2), -GAP_BELOW - box.yMax))
            name = base + "dotbelow"
            add(font, name, ord(letter), pen.glyph(), font["hmtx"][base][0])
            font["hmtx"][name] = font["hmtx"][base]
            kern_like(font, name, base)
        elif letter == "✓":
            add(font, "uni2713", 0x2713, *tick(size * 0.8, cap))
        else:
            glyph, advance = half_ring(100, max(44, round(size * 0.48)), glyf[cmap[ord("h")]].yMax, letter == "ʿ")
            add(font, f"uni{ord(letter):04X}", ord(letter), glyph, advance)
    for code, like in SAME.items():
        for table in font["cmap"].tables:
            if table.isUnicode():
                table.cmap.setdefault(code, cmap[like])
    if todo or any(code not in cmap for code in SAME):
        font.save(path)
    lowest = min(glyf[n].yMin for n in font.getGlyphOrder() if n.endswith("dotbelow") and glyf[n].numberOfContours)
    print(path, "added", "".join(todo) or "nothing", "lowest", lowest, "clip", -font["OS/2"].usWinDescent)


if __name__ == "__main__":
    for file in sys.argv[1:]:
        extend(file)
