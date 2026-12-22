#!/usr/bin/env python3
"""Draws the taught words of Level 1 as outlines (ADR 0030).

    python3 tools/words/bake.py          from the repo root, after changing a Level 1 word

Writes mobile/src/features/grammar/content/outlines.json. A Jest test (taughtWord.test) fails when a
word has no outline or the font has changed, and says to run this again.

HarfBuzz shapes each word in the lesson font, exactly as a phone does, so the letters join as they
should and every mark sits where the font puts it. Each glyph is kept once; a word is a list of glyphs
and places. Where the ending mark, the feminine ending and al- are is read from the shaping too, never
guessed. Teaching Arabic only: nothing here ever takes Quran text.

Needs Node 22 and the system library libharfbuzz.so.0. No Python package.
"""
import ctypes as C
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / 'mobile/assets/fonts/ScheherazadeNew-Regular.ttf'
OUT = ROOT / 'mobile/src/features/grammar/content/outlines.json'

SHADDA = 'ّ'
TAA = 'ة'
ALIF = 'ا'
LAM = 'ل'
VOWELS = set('ًٌٍَُِ')
MARKS = {chr(c) for c in range(0x64B, 0x653)} | {'ٰ'}

hb = C.CDLL('libharfbuzz.so.0')
P, F, U, I = C.c_void_p, C.c_float, C.c_uint, C.c_int


def fn(name, res, *args):
    f = getattr(hb, name)
    f.restype, f.argtypes = res, list(args)
    return f


class Info(C.Structure):
    _fields_ = [(n, C.c_uint32) for n in ('glyph', 'mask', 'cluster', 'v1', 'v2')]


class Pos(C.Structure):
    _fields_ = [(n, C.c_int32) for n in ('xa', 'ya', 'xo', 'yo')] + [('v', C.c_uint32)]


class Extents(C.Structure):
    _fields_ = [(n, C.c_int32) for n in ('x', 'y', 'w', 'h')]


face = fn('hb_face_create', P, P, U)(fn('hb_blob_create_from_file', P, C.c_char_p)(str(FONT).encode()), 0)
font = fn('hb_font_create', P, P)(face)
UPEM = fn('hb_face_get_upem', U, P)(face)
fn('hb_font_set_scale', None, P, I, I)(font, UPEM, UPEM)

# The outline of the glyph being drawn, y down as SVG has it. Each step is written from the point before
# it: the same whole-number points in fewer characters, which keeps the file small in the app's JavaScript.
path = []
here = [0, 0]
MOVE = C.CFUNCTYPE(None, P, P, P, F, F, P)
QUAD = C.CFUNCTYPE(None, P, P, P, F, F, F, F, P)
CUBE = C.CFUNCTYPE(None, P, P, P, F, F, F, F, F, F, P)
SHUT = C.CFUNCTYPE(None, P, P, P, P)


def step(letter, *font_points):
    """One SVG command. A move is absolute, so no part of a glyph depends on where the last one closed."""
    points = [round(v) if i % 2 == 0 else round(-v) for i, v in enumerate(font_points)]
    from_ = [0, 0] if letter == 'M' else here
    values = [v - from_[i % 2] for i, v in enumerate(points)]
    here[:] = points[-2:]
    # A minus sign parts two numbers by itself.
    path.append(letter + ' '.join(map(str, values)).replace(' -', '-'))


callbacks = {
    'move_to': (MOVE, MOVE(lambda a, b, c, x, y, z: step('M', x, y))),
    'line_to': (MOVE, MOVE(lambda a, b, c, x, y, z: step('l', x, y))),
    'quadratic_to': (QUAD, QUAD(lambda a, b, c, p, q, x, y, z: step('q', p, q, x, y))),
    'cubic_to': (CUBE, CUBE(lambda a, b, c, p, q, r, s, x, y, z: step('c', p, q, r, s, x, y))),
    'close_path': (SHUT, SHUT(lambda a, b, c, z: path.append('z'))),
}
pen = fn('hb_draw_funcs_create', P)()
for name, (kind, callback) in callbacks.items():
    fn(f'hb_draw_funcs_set_{name}_func', None, P, kind, P, P)(pen, callback, None, None)
draw = fn('hb_font_draw_glyph', None, P, U, P, P)
extents = fn('hb_font_get_glyph_extents', I, P, U, P)

glyphs, index = [], {}


def glyph(gid):
    """The place of a glyph in the list, adding it the first time: [outline, left, top, right, bottom]."""
    if gid not in index:
        path.clear()
        draw(font, gid, pen, None)
        e = Extents()
        extents(font, gid, C.byref(e))
        index[gid] = len(glyphs)
        glyphs.append([''.join(path), e.x, -e.y, e.x + e.w, -(e.y + e.h)])
    return index[gid]


def shape(text):
    buf = fn('hb_buffer_create', P)()
    # One cluster a character: a mark keeps the place of its own character, a joined glyph that of its first.
    fn('hb_buffer_set_cluster_level', None, P, I)(buf, 1)
    raw = text.encode('utf-32-le')
    fn('hb_buffer_add_utf32', None, P, C.c_char_p, I, U, I)(buf, raw, len(text), 0, len(text))
    fn('hb_buffer_set_direction', None, P, I)(buf, 5)
    fn('hb_buffer_set_script', None, P, C.c_uint32)(buf, 0x41726162)
    fn('hb_buffer_set_language', None, P, P)(buf, fn('hb_language_from_string', P, C.c_char_p, I)(b'ar', -1))
    fn('hb_shape', None, P, P, P, U)(font, buf, None, 0)
    count = U()
    infos = fn('hb_buffer_get_glyph_infos', C.POINTER(Info), P, P)(buf, C.byref(count))
    places = fn('hb_buffer_get_glyph_positions', C.POINTER(Pos), P, P)(buf, C.byref(count))
    x, out = 0, []
    for i in range(count.value):
        if infos[i].glyph == 0:
            raise SystemExit(f'{text}: the lesson font has no letter for {text[infos[i].cluster]!r}')
        out.append((infos[i].cluster, glyph(infos[i].glyph), x + places[i].xo, -places[i].yo))
        x += places[i].xa
    return x, out


def word(text):
    """`w` how wide, `g` its glyphs, and which of them are the ending mark `e`, the feminine ending `t` and al- `a`."""
    width, shaped = shape(text)
    drawn = [(c, g, x, y) for c, g, x, y in shaped if glyphs[g][0]]
    out = {'w': width, 'g': [[g, x, y] for _, g, x, y in drawn]}
    # The glyph that draws a character: its own, or the joined one that began before it.
    of = lambda at: max((k for k in range(len(drawn)) if drawn[k][0] <= at), key=lambda k: drawn[k][0])
    last = len(text) - 1
    if text[last] in VOWELS or text[last] == SHADDA:
        k = of(last)
        if text[drawn[k][0]] in MARKS:
            out['e'] = k
    if TAA in text and all(c in MARKS for c in text[text.rindex(TAA) + 1:]):
        out['t'] = of(text.rindex(TAA))
    start = text.rfind(' ') + 1
    if text[start:start + 2] == ALIF + LAM:
        out['a'] = sorted({of(start), of(start + 1)})
    return out


def main():
    listed = subprocess.run(['node', str(ROOT / 'tools/words/texts.mjs')], check=True, capture_output=True, text=True)
    texts = json.loads(listed.stdout)
    words = {t: word(t) for t in texts}
    data = {'font': hashlib.sha256(FONT.read_bytes()).hexdigest(), 'em': UPEM, 'glyphs': glyphs, 'words': words}
    # One glyph or word a line, so a changed word is one changed line.
    row = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    lines = [f'{{"font":{row(data["font"])},"em":{UPEM},"glyphs":[', ',\n'.join(map(row, glyphs)), '],"words":{',
             ',\n'.join(f'{row(t)}:{row(v)}' for t, v in words.items()), '}}']
    OUT.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    json.loads(OUT.read_text(encoding='utf-8'))
    print(f'{len(words)} words, {len(glyphs)} glyphs, {OUT.stat().st_size // 1024} KB -> {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
