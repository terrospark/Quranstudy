"""The toy village: every Level 1 lesson picture, as a small scene of wood, clay and cloth (ADR 0030).

    blender -b -P tools/pictures/village.py -- OUT_DIR SIZE SAMPLES [name ...]

People are wooden peg dolls, so they have no faces. No scene carries any writing.
"""
import math
import random
import sys
from contextlib import contextmanager

import bmesh
import bpy
from mathutils import Matrix, Vector

# ---------------------------------------------------------------- colours and materials
CREAM, SAND, GOLD, NAVY, TEAL = 'F6DDB0', 'E6BE78', 'EBA21C', '2A3F96', '1F9A8E'
CLAY, ROSE, LEAF, WOOD, DARKWOOD = 'D2552B', 'C23A66', '55963A', 'C4824A', '7A4526'
DARK, WHITE, SKY, BLUE, GRASS = '2A2226', 'FBF7EE', 'A9D3E6', '3C86BE', '86AE5A'
SKINS = ('8C5A3B', 'A9714A', '6E4429')
_mats = {}


def linear(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in v] + [1]


def mat(color, kind='clay'):
    """clay: matt and a little uneven. wood: grain. gloss: glazed or painted. metal. glass. glow."""
    key = (color, kind)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f'{kind}-{color}')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = linear(color)
    b.inputs['Roughness'].default_value = {'gloss': 0.18, 'metal': 0.28, 'glass': 0.05, 'wood': 0.45}.get(kind, 0.7)
    if kind == 'metal':
        b.inputs['Metallic'].default_value = 0.75
    if kind == 'gloss':
        b.inputs['Coat Weight'].default_value = 0.6
    if kind == 'glass':
        b.inputs['Alpha'].default_value = 0.28
    if kind == 'glow':
        b.inputs['Emission Color'].default_value = linear(color)
        b.inputs['Emission Strength'].default_value = 0.9
    if kind in ('clay', 'wood', 'cloth'):
        co = n.new('ShaderNodeTexCoord')
        tex = n.new('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value = {'clay': 5, 'wood': 3, 'cloth': 60}[kind]
        tex.inputs['Detail'].default_value = 4
        if kind == 'wood':
            stretch = n.new('ShaderNodeMapping')
            stretch.inputs['Scale'].default_value = (6, 6, 0.7)
            l.new(co.outputs['Object'], stretch.inputs['Vector'])
            l.new(stretch.outputs['Vector'], tex.inputs['Vector'])
        else:
            l.new(co.outputs['Object'], tex.inputs['Vector'])
        bump = n.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = {'clay': 0.25, 'wood': 0.12, 'cloth': 0.3}[kind]
        bump.inputs['Distance'].default_value = 0.05
        l.new(tex.outputs['Fac'], bump.inputs['Height'])
        l.new(bump.outputs['Normal'], b.inputs['Normal'])
        ramp = n.new('ShaderNodeMix')
        ramp.data_type = 'RGBA'
        c = linear(color)
        ramp.inputs['A'].default_value = [x * (0.62 if kind == 'wood' else 0.86) for x in c[:3]] + [1]
        ramp.inputs['B'].default_value = [min(1, x * 1.16) for x in c[:3]] + [1]
        l.new(tex.outputs['Fac'], ramp.inputs['Factor'])
        l.new(ramp.outputs['Result'], b.inputs['Base Color'])
    _mats[key] = m
    return m


# ---------------------------------------------------------------- shapes
_at = [Matrix.Identity(4)]


@contextmanager
def at(x=0, y=0, z=0, turn=0, s=1, tilt=0, lean=0):
    """Everything made inside is moved, turned (degrees, 90 faces right) and scaled together."""
    m = (Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z')
         @ Matrix.Rotation(math.radians(tilt), 4, 'X') @ Matrix.Rotation(math.radians(lean), 4, 'Y')
         @ Matrix.Scale(s, 4))
    _at.append(_at[-1] @ m)
    yield
    _at.pop()


def put(bm, m, bevel=0.0, smooth=True, local=None, segments=4):
    me = bpy.data.meshes.new('m')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    me.materials.append(m)
    o.matrix_world = _at[-1] @ (local or Matrix.Identity(4))
    if bevel:
        mod = o.modifiers.new('b', 'BEVEL')
        mod.width, mod.segments, mod.limit_method, mod.angle_limit = bevel, segments, 'ANGLE', math.radians(40)
        mod.harden_normals = False
    return o


def turnxyz(rx=0, ry=0, rz=0):
    r = math.radians
    return Matrix.Rotation(r(rz), 4, 'Z') @ Matrix.Rotation(r(ry), 4, 'Y') @ Matrix.Rotation(r(rx), 4, 'X')


def box(w, d, h, x, y, z, m, bevel=0.05, rot=(0, 0, 0)):
    """z is the bottom."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    return put(bm, m, min(bevel, min(w, d, h) * 0.45), local=Matrix.Translation((x, y, z + h / 2)) @ turnxyz(*rot))


def ball(r, x, y, z, m, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=r)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return put(bm, m, local=Matrix.Translation((x, y, z)))


def lathe(profile, m, x=0, y=0, z=0, rot=(0, 0, 0), seg=56, round_=0.0):
    bm = bmesh.new()
    rings = []
    for r, h in profile:
        if r < 1e-5:
            rings.append([bm.verts.new((0, 0, h))])
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), h))
                          for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            f = {len(a): a, len(b): b}
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    return put(bm, m, round_, local=Matrix.Translation((x, y, z)) @ turnxyz(*rot))


def curve(points, n=8):
    """A smooth line through the points, for a turned shape."""
    out = []
    p = [points[0], *points, points[-1]]
    for i in range(1, len(p) - 2):
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * (2 * p[i][a] + (p[i + 1][a] - p[i - 1][a]) * t
                                    + (2 * p[i - 1][a] - 5 * p[i][a] + 4 * p[i + 1][a] - p[i + 2][a]) * t * t
                                    + (3 * p[i][a] - p[i - 1][a] - 3 * p[i + 1][a] + p[i + 2][a]) * t ** 3)
                             for a in (0, 1)))
    out.append(points[-1])
    return [(max(0, r), h) for r, h in out]


def cyl(r, h, x, y, z, m, bevel=0.04, rot=(0, 0, 0), r2=None):
    r2 = r if r2 is None else r2
    return lathe([(0, 0), (r, 0), (r2, h), (0, h)], m, x, y, z, rot, round_=min(bevel, h * 0.45, r * 0.45))


def rod(a, b, r, m, r2=None):
    """A round-ended stick from a to b."""
    a, b = Vector(a), Vector(b)
    r2 = r if r2 is None else r2
    n, length = 8, (b - a).length
    prof = [(r * math.sin(math.pi / 2 * i / n), -r * math.cos(math.pi / 2 * i / n)) for i in range(n + 1)]
    prof += [(r2 * math.cos(math.pi / 2 * i / n), length + r2 * math.sin(math.pi / 2 * i / n)) for i in range(n + 1)]
    prof[0], prof[-1] = (0, -r), (0, length + r2)
    q = (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    bm_o = lathe(prof, m, seg=24)
    bm_o.matrix_world = _at[-1] @ Matrix.Translation(a) @ q
    return bm_o


def flat(points, depth, m, bevel=0.05, x=0, y=0, z=0, rot=(90, 0, 0), segments=5):
    """A cut-out of the outline, standing up and facing the front."""
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((px, py, -depth / 2)) for px, py in points])
    g = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[v for v in g['geom'] if isinstance(v, bmesh.types.BMVert)])
    return put(bm, m, bevel, smooth=False, local=Matrix.Translation((x, y, z)) @ turnxyz(*rot), segments=segments)


def ring(r, t, x, y, z, m, rot=(90, 0, 0), start=0, end=360):
    n = 48
    pts = [math.radians(start + (end - start) * i / n) for i in range(n + 1)]
    c = bpy.data.curves.new('c', 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.use_fill_caps = '3D', t, 5, True
    s = c.splines.new('POLY')
    s.points.add(n)
    for p, a in zip(s.points, pts):
        p.co = (r * math.cos(a), r * math.sin(a), 0, 1)
    o = bpy.data.objects.new('o', c)
    c.materials.append(m)
    bpy.context.collection.objects.link(o)
    o.matrix_world = _at[-1] @ Matrix.Translation((x, y, z)) @ turnxyz(*rot)
    return o


def line(points, t, m):
    c = bpy.data.curves.new('c', 'CURVE')
    c.dimensions, c.bevel_depth = '3D', t
    s = c.splines.new('POLY')
    s.points.add(len(points) - 1)
    for p, a in zip(s.points, points):
        p.co = (*a, 1)
    c.materials.append(m)
    o = bpy.data.objects.new('o', c)
    bpy.context.collection.objects.link(o)
    o.matrix_world = _at[-1]
    return o


def arch(w, h, n=28):
    """An arched opening: straight sides, then a slightly pointed top."""
    r = w / 2
    top = [(r * math.cos(math.pi * i / n), h - r + r * 1.12 * math.sin(math.pi * i / n)) for i in range(n + 1)]
    return [(-r, 0), (r, 0), *top]


# ---------------------------------------------------------------- the village
def ground(r=2.3, color=GRASS):
    lathe([(0, -.42), (r * .93, -.42), (r * .97, -.16), (0, -.16)], mat(WOOD, 'wood'), round_=.05)
    lathe([(0, -.17), (r, -.17), (r, 0), (0, 0)], mat(color), round_=.07)


def spot(x, y, r=.72):
    cyl(r, .07, x, y, 0, mat(GOLD, 'gloss'), .03)


def house(wall=CREAM, roof=CLAY, door=TEAL):
    box(2, 1.6, 1.4, 0, 0, 0, mat(wall), .07)
    for sx in (-1, 1):
        box(1.48, 2.0, .15, sx * .56, 0, 1.68, mat(roof), .05, rot=(0, sx * 40, 0))
    flat([(-.97, 0), (.97, 0), (0, .82)], 1.5, mat(wall), .03, z=1.38)
    flat(arch(.56, .98), .1, mat(DARKWOOD, 'wood'), .02, y=-.8)
    flat(arch(.44, .9), .12, mat(door, 'gloss'), .02, y=-.83)
    ball(.035, .13, -.92, .42, mat(GOLD, 'metal'))
    for x in (-.66, .66):
        box(.36, .08, .4, x, -.8, .6, mat(DARKWOOD, 'wood'), .02)
        box(.27, .1, .31, x, -.81, .645, mat('FFD98A', 'glow'), .02)
        box(.03, .12, .31, x, -.82, .645, mat(DARKWOOD, 'wood'), .005)
    cyl(.14, .06, 0, -.76, 1.72, mat('FFD98A', 'glow'), .02, rot=(90, 0, 0))


def jar(color=CLAY, kind='clay', s=1.0, x=0, y=0, z=0, band=True):
    p = curve([(.2, 0), (.3, .05), (.47, .4), (.42, .74), (.2, .98), (.19, 1.1), (.27, 1.2)])
    with at(x, y, z, s=s):
        lathe([(0, 0), *p, (.21, 1.2), (.15, 1.08), (0, 1.0)], mat(color, kind))
        if band:
            r = next(a for a, h in p if h >= .62)
            ring(r + .005, .028, 0, 0, .62, mat(CREAM if color != CREAM else CLAY, kind), rot=(0, 0, 0))
        for sx in (-1, 1):
            ring(.15, .035, sx * .31, 0, .88, mat(color, kind))


def table(w=2.2, d=1.2, h=1.0):
    box(w, d, .13, 0, 0, h - .13, mat(WOOD, 'wood'), .05)
    for x in (-1, 1):
        for y in (-1, 1):
            rod((x * (w / 2 - .18), y * (d / 2 - .18), .06), (x * (w / 2 - .18), y * (d / 2 - .18), h - .15), .07, mat(DARKWOOD, 'wood'))


def desk():
    table(2.5, 1.2, 1.25)
    box(.75, 1.0, .72, .72, 0, .42, mat(WOOD, 'wood'), .04)
    for z in (.48, .81):
        box(.62, .06, .27, .72, -.51, z, mat(SAND, 'wood'), .02)
        ball(.045, .72, -.56, z + .135, mat(GOLD, 'metal'))


def book(color=NAVY, w=1.0, h=1.36, t=.26):
    """Lying down, spine to the left."""
    box(w - .06, h - .1, t - .08, .02, 0, .04, mat(WHITE), .01)
    for z in (0, t - .05):
        box(w, h, .05, 0, 0, z, mat(color, 'cloth'), .02)
    box(.07, h, t, -w / 2, 0, 0, mat(color, 'cloth'), .03)
    for y in (-.46, .46):
        box(w * .99, .06, .012, .01, y * h * .8, t - .006, mat(GOLD), .004)
    ring(.2, .022, 0, 0, t, mat(GOLD), rot=(0, 0, 0))
    cyl(.09, .03, 0, 0, t - .01, mat(GOLD), .01)


def tree(s=1.0, x=0, y=0):
    with at(x, y, s=s):
        lathe(curve([(.24, 0), (.15, .25), (.12, .8), (.1, 1.3)]), mat(DARKWOOD, 'wood'))
        rod((0, 0, .8), (.38, -.05, 1.3), .06, mat(DARKWOOD, 'wood'))
        for i, (a, b, c, r) in enumerate([(0, 0, 1.75, .62), (-.5, -.05, 1.45, .43), (.52, -.08, 1.5, .45),
                                          (-.24, -.25, 2.1, .42), (.3, -.1, 2.14, .42), (.05, -.42, 1.5, .4)]):
            ball(r, a, b, c, mat(LEAF if i % 2 else '74A552'))
        for a, b, c in [(-.42, -.45, 1.5), (.2, -.77, 1.62), (.62, -.47, 1.62), (-.2, -.63, 2.1), (.36, -.5, 2.12)]:
            ball(.085, a, b, c, mat(CLAY, 'gloss'))


def crescent(r=1.0, bite=.8, shift=.42, n=40):
    """The outline of a young moon."""
    x = (r * r - bite * bite + shift * shift) / (2 * shift)
    y = math.sqrt(r * r - x * x)
    a, b = math.atan2(y, x), math.atan2(y, x - shift)
    outer = [(r * math.cos(t), r * math.sin(t)) for t in (a + (2 * math.pi - 2 * a) * i / n for i in range(n + 1))]
    inner = [(shift + bite * math.cos(t), bite * math.sin(t))
             for t in (2 * math.pi - b - (2 * math.pi - 2 * b) * i / n for i in range(1, n))]
    return outer + inner


def starshape(r=1.0, k=.5, points=5):
    return [(q * math.sin(math.pi * i / points), q * math.cos(math.pi * i / points))
            for i in range(points * 2) for q in [r if i % 2 == 0 else r * k]]


def mosque():
    box(2.3, 1.7, 1.15, .1, 0, 0, mat(WHITE), .06)
    box(2.4, 1.8, .1, .1, 0, 1.12, mat(SAND), .03)
    for i in range(6):
        cyl(.09, .15, -.9 + i * .4, -.78, 1.2, mat(WHITE), .04, r2=.03)
    cyl(.72, .2, .1, .05, 1.2, mat(WHITE), .04)
    lathe(curve([(.7, 0), (.8, .25), (.62, .68), (.2, .98), (.04, 1.15), (0, 1.17)]), mat(TEAL, 'gloss'), .1, .05, 1.4)
    rod((.1, .05, 2.5), (.1, .05, 2.8), .03, mat(GOLD, 'metal'))
    flat(crescent(.15, .12, .07), .05, mat(GOLD, 'metal'), .01, .1, .05, 2.98, rot=(90, -90, 0))
    flat(arch(.62, .92), .1, mat(GOLD, 'gloss'), .02, x=.1, y=-.85)
    flat(arch(.48, .82), .12, mat(NAVY, 'gloss'), .02, x=.1, y=-.87)
    for x in (-.62, .82):
        flat(arch(.3, .5), .1, mat('FFD98A', 'glow'), .02, x=x, y=-.83, z=.35)
    with at(-1.35, -.3):
        cyl(.27, 2.2, 0, 0, 0, mat(WHITE), .04, r2=.21)
        cyl(.36, .12, 0, 0, 2.15, mat(SAND), .04)
        cyl(.17, .5, 0, 0, 2.25, mat(WHITE), .03)
        lathe(curve([(.22, 0), (.23, .1), (.1, .38), (0, .55)]), mat(TEAL, 'gloss'), z=2.74)
        ball(.05, 0, 0, 3.32, mat(GOLD, 'metal'))


def school():
    box(3.1, 1.3, 1.25, 0, 0, 0, mat('F0CE86'), .05)
    box(3.25, 1.45, .13, 0, 0, 1.23, mat(CLAY), .04)
    box(1.05, 1.5, 1.75, 0, -.08, 0, mat(CREAM), .05)
    flat([(-.68, 0), (.68, 0), (0, .5)], 1.6, mat(CLAY), .03, y=-.08, z=1.74)
    flat(arch(.52, .82), .1, mat(NAVY, 'gloss'), .02, y=-.84)
    for x in (-1.22, -.82, .82, 1.22):
        box(.27, .08, .5, x, -.65, .45, mat(WHITE), .02)
        box(.2, .1, .42, x, -.66, .49, mat(SKY, 'gloss'), .02)
    with at(0, -.9, 1.28, tilt=62):                                    # an open book over the door
        for s in (-1, 1):
            box(.27, .34, .06, s * .135, 0, 0, mat(WHITE), .02, rot=(0, s * -14, 0))
    rod((1.42, .3, 1.3), (1.42, .3, 2.55), .035, mat(DARKWOOD, 'wood'))
    flat([(0, 0), (.62, .06), (.62, .42), (0, .4)], .04, mat(TEAL, 'cloth'), .01, 1.42, .3, 2.1)


def car(color=CLAY):
    """Side on, driving to the right."""
    body = [(-1.25, .3), (1.25, .3), (1.32, .55), (1.2, .78), (.72, .86), (.4, 1.32), (-.62, 1.32), (-.98, .86), (-1.28, .78)]
    flat(body, 1.05, mat(color, 'gloss'), .12)
    flat([(-.76, .86), (-.5, 1.2), (-.12, 1.2), (-.12, .86)], 1.1, mat(SKY, 'gloss'), .03)
    flat([(0, .86), (0, 1.2), (.32, 1.2), (.55, .86)], 1.1, mat(SKY, 'gloss'), .03)
    for x in (-.74, .76):
        for y in (-.52, .52):
            cyl(.33, .2, x, y + .1, .33, mat(DARK), .06, rot=(90, 0, 0))
            cyl(.16, .23, x, y + .11, .33, mat(GOLD, 'metal'), .04, rot=(90, 0, 0))
    ball(.09, 1.24, -.35, .62, mat('FFE7A8', 'glow'))
    box(.05, .5, .08, -1.27, -.1, .6, mat(ROSE, 'gloss'), .02)


def doll(who='man', robe=None, skin=0, left=None, right=None, cap=WHITE, legs=None, turn=0, x=0, y=0, z=0, s=1.0):
    """A peg doll facing the front. left and right are where the hands are; none hangs at the side.
    who: man, woman, boy, girl. legs: 'walk' for a stride."""
    child = who in ('boy', 'girl')
    robe = robe or {'man': NAVY, 'woman': TEAL, 'boy': GOLD, 'girl': ROSE}[who]
    cloth, sk = mat(robe, 'cloth'), mat(SKINS[skin], 'wood')
    with at(x, y, z, turn, s * (.7 if child else 1)):
        if legs or who == 'boy':
            lathe(curve([(.36, .56), (.37, .62), (.34, 1.05), (.2, 1.33), (0, 1.38)]), cloth)
            lathe([(0, .56), (.36, .56)], cloth)
            stride = .38 if legs == 'walk' else 0
            for sx, dy in ((-1, -stride), (1, stride)):
                rod((sx * .15, 0, .6), (sx * .15, dy, .14), .135, mat(DARK if robe == NAVY else NAVY, 'cloth'), .11)
                ball(.13, sx * .15, dy - .07, .1, mat(DARKWOOD), (1, 1.5, .75))
        else:
            wide = .56 if who in ('woman', 'girl') else .47
            lathe([(0, 0), *curve([(wide - .03, 0), (wide, .06), (.42, .6), (.35, 1.05), (.21, 1.33), (0, 1.38)])], cloth)
        k = 1.18 if child else 1
        hz = 1.36 + .29 * k
        ball(.33 * k, 0, -.03, hz, sk)
        if who in ('woman', 'girl'):
            scarf = mat({'woman': CREAM, 'girl': WHITE}[who] if robe != CREAM else NAVY, 'cloth')
            ball(.39 * k, 0, .075, hz + .02, scarf, (1, 1, 1.06))
            lathe(curve([(.52, .82), (.5, .9), (.38, 1.22), (.3, 1.45), (.24, 1.6)]), scarf)
        elif who == 'man':
            ball(.29, 0, -.09, hz - .12, mat(DARK), (1.02, .98, .82))
            lathe([(0, 0), (.32, 0), (.29, .23), (0, .25)], mat(cap, 'cloth'), z=hz + .12, round_=.05)
        else:
            ball(.345 * k, 0, .06, hz + .06, mat(DARK))
        for sx, hand in ((-1, left), (1, right)):
            hand = hand or (sx * .5, -.08, .68)
            a = Vector((sx * .31, -.02, 1.14))
            b = a + (Vector(hand) - a) * .93
            rod(a, b, .115, cloth, .1)
            ball(.1, *hand, sk)


def openbook(x=0, y=0, z=0, tilt=50, s=1.0):
    with at(x, y, z, tilt=tilt, s=s):
        for k in (-1, 1):
            box(.42, .54, .04, k * .21, 0, 0, mat(CLAY, 'gloss'), .015, rot=(0, k * -12, 0))
            box(.38, .48, .06, k * .2, 0, .04, mat(WHITE), .02, rot=(0, k * -12, 0))


def pupil(who, skin=0):
    doll(who, robe=NAVY if who == 'boy' else TEAL, skin=skin, left=(-.27, -.5, .92), right=(.27, -.5, .92))
    openbook(0, -.42, .7, 48, .8)


def lesson(who, skin=0):
    """A teacher at the board. The board shows shapes, never writing."""
    with at(.62, .35):
        for x in (-.7, .7):
            rod((x, .1, 0), (x * .9, 0, 2.1), .05, mat(DARKWOOD, 'wood'))
        box(1.9, .1, 1.25, 0, -.05, .85, mat(DARKWOOD, 'wood'), .04)
        box(1.72, .1, 1.07, 0, -.08, .94, mat('2F5D4E'), .02)
        ring(.2, .025, -.42, -.15, 1.6, mat(WHITE))
        line([(.1, -.15, 1.42), (.3, -.15, 1.8), (.5, -.15, 1.42), (.1, -.15, 1.42)], .025, mat(WHITE))
        line([(-.6, -.15, 1.18), (.55, -.15, 1.18)], .025, mat(GOLD))
    with at(-.85, -.25, turn=18):
        doll(who, skin=skin, robe=CLAY if who == 'man' else ROSE, right=(.72, -.12, 1.35), cap=NAVY)
        rod((.7, -.12, 1.33), (1.2, 0, 1.62), .025, mat(WOOD, 'wood'))


def arrow(length=1.2, x=0, y=0, turn=0):
    p = [(0, -.11), (length - .42, -.11), (length - .42, -.3), (length, 0), (length - .42, .3), (length - .42, .11), (0, .11)]
    flat(p, .09, mat(GOLD, 'gloss'), .03, x, y, .06, rot=(0, 0, turn))


def panel(color, frame=WOOD):
    """An arched board with a painted sky: the stage for what is seen in the sky."""
    flat(arch(3.5, 4.0), .26, mat(frame, 'wood'), .08)
    flat(arch(3.14, 3.72), .3, mat(color), .03, y=-.02, z=.17)
    lathe([(0, -.3), (2.1, -.3), (2.1, 0), (0, 0)], mat(frame, 'wood'), y=-.2, round_=.08)


def glass(ice=False):
    lathe(curve([(.56, .03), (.6, .3), (.7, 1.75)]), mat('DDF0F6', 'glass'))
    lathe([(0, 0), (.56, 0), (.58, .12), (0, .12)], mat('DDF0F6', 'glass'), round_=.03)
    ring(.7, .03, 0, 0, 1.75, mat(WHITE, 'gloss'), rot=(0, 0, 0))
    lathe([(0, .12), (.55, .12), (.64, 1.3), (0, 1.3)], mat('4FA6D8' if not ice else '7CC4E6', 'gloss'), round_=.03)
    if ice:
        for x, y, z, r in [(-.24, -.2, 1.16, 20), (.25, -.12, 1.2, 50), (0, .25, 1.24, 10), (.02, -.1, 1.45, 35)]:
            box(.4, .4, .4, x, y, z, mat('F2FBFF', 'gloss'), .07, rot=(r, r / 2, r))


def snowflake(s=1.0):
    with at(s=s):
        for i in range(6):
            a = math.pi * i / 3
            d = Vector((math.sin(a), 0, math.cos(a)))
            rod((0, 0, 0), d * .6, .05, mat('8FC7E8', 'gloss'))
            for t in (-1, 1):
                b = a + t * .75
                rod(d * .34, d * .34 + Vector((math.sin(b), 0, math.cos(b))) * .2, .04, mat('8FC7E8', 'gloss'))


def pair():
    """Two people talking; the one in front points to who they are talking about."""
    doll('girl', robe=GOLD, turn=48, x=-1.0, y=.5, s=1.12)
    doll('boy', robe=LEAF, turn=28, x=-1.12, y=-.5, s=1.12, skin=1, right=(.98, -.3, 1.24))


# ---------------------------------------------------------------- the pictures
S = {}


def scene(f):
    S[f.__name__.rstrip('_')] = f
    return f


@scene
def house_():
    ground()
    with at(0, .15, turn=-24):
        house()
    tree(.55, 1.55, .5)
    ball(.2, -1.45, -.9, .12, mat(LEAF)), ball(.15, -1.2, -1.15, .1, mat('74A552'))


@scene
def door():
    box(2.3, .4, 3.0, 0, .12, 0, mat(CREAM), .1)
    flat(arch(1.6, 2.62), .3, mat(DARKWOOD, 'wood'), .05, y=-.1)
    flat(arch(1.34, 2.46), .34, mat(TEAL, 'wood'), .03, y=-.12)
    for x in (-.33, 0, .33):
        box(.025, .03, 2.2, x, -.29, .08, mat(DARK), .005)
    for z in (.55, 1.65):
        box(1.22, .05, .13, 0, -.3, z, mat(GOLD, 'metal'), .02)
    ring(.13, .035, .42, -.36, 1.12, mat(GOLD, 'metal'))
    box(2.0, .8, .14, 0, -.42, -.12, mat(SAND), .04)


@scene
def book_():
    with at(tilt=58, turn=-16):
        book()


@scene
def pen():
    with at(lean=38):
        lathe([(0, 0), (.03, .02), (.13, .42), (0, .42)], mat(GOLD, 'metal'))
        lathe([(0, .4), (.15, .4), (.19, .6), (.19, 1.5), (0, 1.5)], mat(NAVY, 'gloss'), round_=.02)
        cyl(.205, .1, 0, 0, 1.46, mat(GOLD, 'metal'), .02)
        lathe([(0, 1.55), (.2, 1.55), (.19, 2.5), (.12, 2.62), (0, 2.64)], mat(NAVY, 'gloss'), round_=.02)
        box(.07, .06, .72, 0, -.23, 1.78, mat(GOLD, 'metal'), .025)


def peak(r, h, x, y, seed):
    random.seed(seed)
    bm = bmesh.new()
    snow = bmesh.new()
    seg, rows = 14, 7
    pts = [[(q * (1 + random.uniform(-.13, .13))) for _ in range(seg)] for q in [r * (1 - i / rows) ** 1.12 for i in range(rows)]]

    def build(b, lo, hi, grow):
        rings = [[b.verts.new((x + pts[i][k] * grow * math.cos(2 * math.pi * k / seg), y + pts[i][k] * grow * math.sin(2 * math.pi * k / seg),
                               h * i / rows - (.2 * (k % 2) if i == lo and lo else 0))) for k in range(seg)] for i in range(lo, hi)]
        tip = b.verts.new((x, y, h * (1 + (grow - 1) * .5)))
        for p, q in zip(rings, rings[1:]):
            for k in range(seg):
                b.faces.new((p[k], p[(k + 1) % seg], q[(k + 1) % seg], q[k]))
        for k in range(seg):
            b.faces.new((rings[-1][k], rings[-1][(k + 1) % seg], tip))
    build(bm, 0, rows, 1)
    build(snow, 4, rows, 1.1)
    put(bm, mat('8C8FB0'), smooth=False)
    put(snow, mat(WHITE), smooth=False)


@scene
def mountain():
    ground()
    peak(1.45, 2.9, .15, .3, 3)
    peak(.95, 1.7, -1.05, .1, 5)
    peak(.8, 1.35, 1.3, -.1, 8)
    for x, y, s in [(-1.2, -1.15, .8), (-.75, -1.45, .6), (.9, -1.4, .75), (1.4, -1.05, .55)]:
        for z, r in ((.12, .3), (.36, .23), (.58, .15)):
            cyl(r * s, .34 * s, x, y, z * s, mat(LEAF), .03, r2=.02)


def hung(shape, y=-.62):
    flat(shape, .42, mat(GOLD, 'gloss'), .17, 0, y, 2.05, segments=8)


@scene
def star():
    panel(NAVY)
    hung(starshape(1.12, .52))
    for x, z, r in [(-1.1, 3.0, .07), (1.05, 2.85, .09), (-1.2, 1.0, .06), (1.2, 1.15, .07), (.1, 3.55, .06)]:
        ball(r, x, -.2, z, mat('FFF0C4', 'glow'))


@scene
def moon():
    panel(NAVY)
    with at(0, -.62, 2.0, lean=-24):
        flat(crescent(1.12, .92, .5), .4, mat('F7C95C', 'gloss'), .12, segments=8)
    flat(starshape(.26, .5), .16, mat(GOLD, 'gloss'), .05, .5, -.5, 2.2)
    for x, z, r in [(-1.15, 3.0, .07), (1.15, 2.75, .07), (1.2, 1.1, .06), (-1.25, 1.0, .06)]:
        ball(r, x, -.2, z, mat('FFF0C4', 'glow'))


@scene
def sun():
    panel(SKY)
    for i in range(12):
        a = math.pi * i / 6
        d = Vector((math.sin(a), 0, math.cos(a)))
        c = Vector((0, -.4, 2.0))
        rod(c + d * .9, c + d * (1.28 if i % 2 else 1.42), .085, mat(CLAY if i % 2 else GOLD, 'gloss'), .05)
    ball(.78, 0, -.42, 2.0, mat('F5B52E', 'gloss'), (1, .6, 1))


@scene
def dawn():
    panel('E9825A')
    ball(.72, .1, -.22, 1.3, mat('FFBE1E', 'gloss'), (1, .3, 1))
    for i in range(7):
        a = math.radians(-78 + 26 * i)
        d = Vector((math.sin(a), 0, math.cos(a)))
        rod(Vector((.1, -.2, 1.3)) + d * .9, Vector((.1, -.2, 1.3)) + d * 1.3, .055, mat('FFC94F', 'gloss'), .03)
    for w, h, x, y, c in [(2.3, 1.3, -.75, -.55, '7C8CB8'), (2.2, 1.0, .85, -.85, '516AA0'), (2.6, .62, -.25, -1.2, '35497A')]:
        hill = [(w / 2 * math.cos(math.pi * i / 30), h * math.sin(math.pi * i / 30)) for i in range(31)]
        flat(hill, .22, mat(c), .05, x, y)


@scene
def sea():
    ground(2.3, SAND)
    for i, (c, y) in enumerate([('1F5E96', 1.15), ('2B78B4', .5), ('3C93CB', -.2), ('6DB9DF', -.9)]):
        w = math.sqrt(2.15 ** 2 - y ** 2)
        n = 60
        top = [(w - 2 * w * k / n, .95 - .2 * i + .17 * abs(math.sin((w - 2 * w * k / n) * 2.6 + i * 1.1)) ** .7) for k in range(n + 1)]
        flat([(-w, 0), (w, 0), *top], .5, mat(c, 'gloss'), .035, y=y)
    with at(.1, .16, .82, lean=-5):
        flat([(-.7, .4), (.75, .4), (.5, 0), (-.45, 0)], .42, mat(CLAY, 'wood'), .06)
        rod((0, 0, .3), (0, 0, 1.75), .035, mat(DARKWOOD, 'wood'))
        flat([(.07, .5), (.72, .55), (.07, 1.7)], .05, mat(WHITE, 'cloth'), .015)
        flat([(-.07, .55), (-.5, .6), (-.07, 1.45)], .05, mat(GOLD, 'cloth'), .015)


@scene
def water():
    glass()


@scene
def cold():
    glass(True)
    with at(-1.0, -.35, .62):
        snowflake()
    with at(.98, -.4, .4):
        snowflake(.62)


@scene
def mosque_():
    ground(2.35, SAND)
    with at(0, .15, turn=-14, s=.95):
        mosque()
    tree(.42, 1.75, -.75)


@scene
def desk_():
    with at(turn=-22):
        desk()


@scene
def bookOnDesk():
    with at(turn=-22):
        desk()
        with at(-.25, -.05, 1.25, turn=-15, s=.8):
            book(ROSE)


@scene
def city():
    ground(2.45, SAND)
    with at(-.95, .55, s=.62):
        mosque()
    with at(1.05, .75, s=.55):
        school()
    for x, y, h, c, w in [(-.05, 1.35, 2.6, '8FA9C9', .62), (.55, 1.5, 2.1, CREAM, .6), (-.7, 1.6, 1.9, 'E3A97E', .6)]:
        box(w, w, h, x, y, 0, mat(c), .04)
        for z in range(int(h / .4) - 1):
            for k in (-.15, .15):
                box(.12, .05, .18, x + k, y - w / 2, .4 + z * .4, mat('FFD98A', 'glow'), .01)
    for x, y, t, c, d in [(-1.35, -.8, -20, CLAY, TEAL), (.95, -.65, 14, TEAL, CLAY)]:
        with at(x, y, turn=t, s=.42):
            house(roof=c, door=d)
    with at(-.2, -1.35, s=.3, turn=-8):
        car()
    tree(.36, .15, -.5), tree(.32, 1.85, -.35), tree(.3, -.55, -.7)


@scene
def key():
    with at(tilt=0, lean=48):
        m = mat(GOLD, 'metal')
        for a in range(3):
            t = 2 * math.pi * a / 3 + math.pi / 2
            ring(.3, .1, .32 * math.cos(t), 0, 2.2 + .32 * math.sin(t), m)
        rod((0, 0, 0), (0, 0, 1.75), .1, m)
        cyl(.17, .13, 0, 0, 1.55, m), cyl(.15, .1, 0, 0, 1.3, m)
        box(.42, .13, .16, .24, 0, .02, m, .03), box(.3, .13, .16, .18, 0, .32, m, .03)


@scene
def car_():
    with at(turn=-24):
        car()


@scene
def tree_():
    ground(1.35)
    tree()


@scene
def school_():
    ground(2.45, SAND)
    with at(0, .2, turn=-14, s=1.06):
        school()
    tree(.45, -1.75, -.85)


def bed():
    box(1.5, 2.5, .3, 0, 0, .25, mat(WOOD, 'wood'), .06)
    box(1.6, .15, 1.25, 0, 1.25, 0, mat(DARKWOOD, 'wood'), .07), box(1.6, .15, .7, 0, -1.25, 0, mat(DARKWOOD, 'wood'), .07)
    box(1.42, 2.36, .3, 0, 0, .48, mat(WHITE, 'cloth'), .12)
    box(1.52, 1.6, .3, 0, -.38, .55, mat(TEAL, 'cloth'), .12)
    box(1.54, .28, .32, 0, .36, .56, mat(GOLD, 'cloth'), .1)
    box(1.05, .52, .28, 0, .88, .72, mat(CREAM, 'cloth'), .13)


@scene
def bed_():
    with at(turn=-52):
        bed()


@scene
def room():
    box(3.4, 3.4, .2, 0, 0, -.2, mat(WOOD, 'wood'), .04)
    box(3.4, .16, 2.6, 0, 1.7, -.2, mat('F2D9B4'), .04)
    box(.16, 3.4, 2.6, -1.7, 0, -.2, mat('E9C79A'), .04)
    cyl(.95, .04, .25, -.6, 0, mat(ROSE, 'cloth'), .015), cyl(.7, .05, .25, -.6, 0, mat(CREAM, 'cloth'), .015)
    flat(arch(.9, 1.2), .1, mat(DARKWOOD, 'wood'), .02, x=-.65, y=1.6, z=.85)
    flat(arch(.74, 1.08), .12, mat(SKY, 'gloss'), .02, x=-.65, y=1.58, z=.91)
    with at(.95, .55, s=.78):
        bed()
    with at(-1.1, .9, s=.55):
        table(1.0, 1.0, 1.0)
        cyl(.1, .5, 0, 0, 1, mat(GOLD, 'metal')), cyl(.4, .5, 0, 0, 1.45, mat('FFE2A0', 'glow'), .03, r2=.24)
    with at(-1.1, -.8, s=.5):
        jar(TEAL, 'gloss')
        for a in range(5):
            rod((0, 0, 1.1), (.4 * math.cos(a * 1.26), .4 * math.sin(a * 1.26), 1.95), .09, mat(LEAF), .02)


@scene
def big():
    jar(GOLD, 'gloss', 2.0, .35)
    jar('CDBfA6', 'clay', .75, -1.05, -.35)


@scene
def small():
    jar('CDBFA6', 'clay', 2.0, .35)
    jar(GOLD, 'gloss', .75, -1.05, -.35)


@scene
def newJar():
    jar(TEAL, 'gloss', 1.6)
    for x, z, r in [(-.95, 1.75, .22), (.98, 1.35, .16), (.85, 1.95, .11)]:
        flat(starshape(r, .3, 4), .04, mat(GOLD, 'glow'), .01, x, -.4, z)


@scene
def oldJar():
    jar('A9835F', 'clay', 1.6, band=False)

    def on(a, h):                                                       # a point on the jar's belly
        p = curve([(.2, 0), (.3, .05), (.47, .4), (.42, .74), (.2, .98), (.19, 1.1), (.27, 1.2)], 20)
        r = min(p, key=lambda q: abs(q[1] - h))[0] + .004
        return (1.6 * r * math.sin(a), -1.6 * r * math.cos(a), 1.6 * h)
    for crack in ([(-.1, .95), (.05, .84), (-.12, .72), (.1, .58), (0, .45), (.14, .32), (.06, .2)],
                  [(.1, .58), (.32, .52), (.42, .4), (.6, .34)], [(-.12, .72), (-.36, .66), (-.5, .52)]):
        fine = [tuple(c[k] + (d[k] - c[k]) * i / 5 for k in (0, 1)) for c, d in zip(crack, crack[1:]) for i in range(6)]
        line([on(a, h) for a, h in fine], .022, mat(DARK))
    for x, y, r in [(.75, -.5, 20), (.98, -.25, 60)]:
        box(.3, .22, .08, x, y, 0, mat('A9835F'), .02, rot=(0, 0, r))


@scene
def makkah():
    lathe([(0, -.3), (2.4, -.3), (2.4, 0), (0, 0)], mat('EFE2C8', 'gloss'), round_=.06)
    for r in (1.55, 1.95):
        ring(r, .015, 0, 0, .0, mat('C9BFA9'), rot=(0, 0, 0))
    with at(0, .1, turn=-32):
        box(1.72, 1.62, .1, 0, 0, 0, mat('D8CDB8'), .03)
        box(1.55, 1.45, 1.9, 0, 0, .08, mat('17151A', 'cloth'), .03)
        box(1.575, 1.475, .2, 0, 0, 1.38, mat(GOLD, 'metal'), .01)
        box(.36, .04, .72, .4, -.735, .5, mat(GOLD, 'metal'), .015)
    for i in range(9):
        a = math.radians(22 + 17 * i)
        with at(2.12 * math.cos(a), 2.12 * math.sin(a), turn=math.degrees(a) - 90):
            flat([*arch(.62, 1.0)], .16, mat(WHITE), .02), flat(arch(.4, .8), .19, mat('B9A98C'), .01)


for _n, _kw in {'man': {'who': 'man'}, 'woman': {'who': 'woman', 'skin': 1}, 'boy': {'who': 'boy', 'skin': 1}, 'girl': {'who': 'girl'}}.items():
    S[_n] = (lambda kw: lambda: doll(turn=-12, **kw))(_kw)
S['student'] = lambda: pupil('boy', 1)
S['studentGirl'] = lambda: pupil('girl')
S['teacher'] = lambda: lesson('man')
S['teacherWoman'] = lambda: lesson('woman', 1)


@scene
def girlAndBoy():
    doll('girl', x=-.5, turn=10), doll('boy', x=.5, turn=-10, skin=1)


def parent(who):
    ground(1.75, SAND)
    spot(-.45, .1)
    doll(who, x=-.45, y=.1, z=.07, turn=8, right=(.62, -.12, .86))
    doll('boy' if who == 'man' else 'girl', x=.72, y=-.05, turn=-8, skin=1 if who == 'man' else 0, left=(-.72, -.1, 1.28))


S['father'] = lambda: parent('man')
S['mother'] = lambda: parent('woman')


def meant(who, n):
    """The two who talk, and on the gold spot the one or the three they mean."""
    ground(1.75 if n == 1 else 2.05, SAND)
    pair()
    if n == 1:
        spot(.72, .1, .74)
        doll(who, x=.72, y=.1, z=.07, turn=-20, s=1.12)
    else:
        spot(.95, .45, 1.15)
        for x, y, r, k in [(.35, .5, None, 0), (1.05, .05, CREAM if who == 'man' else ROSE, 1), (1.55, .75, CLAY if who == 'man' else NAVY, 2)]:
            doll(who, robe=r, x=x, y=y, z=.07, turn=-20, skin=k, s=.88)


S['he'] = lambda: meant('man', 1)
S['she'] = lambda: meant('woman', 1)
S['they'] = lambda: meant('man', 3)
S['theyWomen'] = lambda: meant('woman', 3)


@scene
def calling():
    doll('man', robe=CLAY, turn=55, left=(-.26, -.42, 1.55), right=(.26, -.42, 1.55))
    for i, r in enumerate((.55, .9, 1.25)):
        ring(r, .055, .35, -.35, 1.6, mat(GOLD, 'gloss'), start=-36, end=36)


@scene
def sitting():
    ground(1.6, SAND)
    with at(turn=38):
        box(1.3, .75, .16, 0, .2, .62, mat(WOOD, 'wood'), .05)
        for x in (-.5, .5):
            box(.14, .62, .64, x, .2, 0, mat(DARKWOOD, 'wood'), .04)
        cl = mat(NAVY, 'cloth')
        with at(0, .2, .12):
            lathe([(0, .62), *curve([(.37, .62), (.39, .7), (.34, 1.1), (.21, 1.36), (0, 1.41)])], cl)
            ball(.33, 0, -.03, 1.69, mat(SKINS[0], 'wood')), ball(.29, 0, -.09, 1.57, mat(DARK), (1.02, .98, .82))
            lathe([(0, 0), (.32, 0), (.29, .23), (0, .25)], mat(WHITE, 'cloth'), z=1.81, round_=.05)
            for sx in (-1, 1):
                rod((sx * .17, -.05, .8), (sx * .18, -.68, .8), .18, cl, .165)
                rod((sx * .18, -.7, .78), (sx * .18, -.72, .12), .15, cl, .13)
                ball(.13, sx * .18, -.82, .0, mat(DARKWOOD), (1, 1.5, .75))
                rod((sx * .31, -.02, 1.17), (sx * .24, -.5, .99), .11, cl, .1), ball(.1, sx * .23, -.55, .98, mat(SKINS[0], 'wood'))


@scene
def praying():
    with at(turn=32):
        box(1.5, 2.5, .06, 0, -.35, -.06, mat(ROSE, 'cloth'), .02)
        flat(arch(1.15, 2.1), .03, mat(CREAM, 'cloth'), .005, 0, .62, .01, rot=(0, 0, 180))
        flat(arch(.95, 1.92), .035, mat(TEAL, 'cloth'), .005, 0, .55, .012, rot=(0, 0, 180))
        doll('man', robe='A9CBDD', cap=WHITE, y=.25, left=(.08, -.42, 1.0), right=(-.06, -.47, 1.03))


@scene
def walking():
    ground(1.4, SAND)
    doll('man', robe=TEAL, legs='walk', turn=68, x=.3, left=(-.44, .42, .8), right=(.44, -.5, .85))
    for i in range(4):
        ball(.1, -.32 - .27 * i, -.12 + (.2 if i % 2 else -.1), 0, mat('B98F55'), (1.5, .8, .2))


def heights(which):
    ground(1.55, SAND)
    spot(-.6 if which == 'tall' else .7, 0)
    doll('man', x=-.6, s=1.3, turn=8, z=.07 if which == 'tall' else 0)
    doll('man', robe=CLAY, x=.7, s=.8, turn=-8, skin=1, z=.07 if which == 'short' else 0)


S['tall'] = lambda: heights('tall')
S['short'] = lambda: heights('short')


def place(x, y, z, s=.85, high=1.0):
    ground(1.42, SAND)
    with at(turn=0):
        table(1.9, .9, high)
    jar(GOLD, 'gloss', s, x, y, z)


S['on'] = lambda: place(0, 0, 1.0)
S['under'] = lambda: place(0, -.05, 0, .72, 1.25)
S['behind'] = lambda: place(0, .92, 0, 1.4, .95)
S['inFront'] = lambda: place(0, -1.2, 0, 1.15, .95)


@scene
def inside():
    m, d = mat(WOOD, 'wood'), mat(DARKWOOD, 'wood')
    for i in range(6):
        ring(.78 + .035 * i, .085, 0, 0, .08 + .155 * i, m if i % 2 else mat(SAND, 'wood'), rot=(0, 0, 0))
    cyl(.75, .08, 0, 0, 0, d)
    ring(1.0, .1, 0, 0, 1.0, d, rot=(0, 0, 0))
    jar(GOLD, 'gloss', 1.3, 0, 0, .1)


@scene
def near():
    ground(1.8, GRASS)
    doll('boy', robe=NAVY, x=-.45, turn=60, s=1.25, skin=1, left=(-.3, -.75, .95), right=(.3, -.8, 1.0))
    jar(GOLD, 'gloss', .95, .68, -.2)


@scene
def far():
    ground(2.4, GRASS)
    lathe(curve([(1.2, 0), (1.08, .5), (.7, 1.1), (.3, 1.32), (0, 1.36)]), mat('74A552'), 1.0, 1.05)
    jar(GOLD, 'gloss', .6, 1.0, 1.05, 1.33)
    doll('boy', robe=NAVY, x=-1.25, y=-1.05, turn=125, s=1.25, skin=1, right=(.25, -.85, 1.42))
    line([(-.6 + .22 * i, -.7 + .2 * i, .03) for i in range(6)], .035, mat(SAND))


@scene
def goingTo():
    ground(2.45, SAND)
    with at(1.1, .6, turn=-38, s=.95):
        house()
    doll('man', robe=TEAL, legs='walk', x=-1.4, y=-.35, turn=75, s=.82, left=(-.44, .42, .8), right=(.44, -.5, .85))
    arrow(1.35, -.95, -1.1, 14)


@scene
def comingFrom():
    ground(2.45, SAND)
    with at(-1.1, .6, turn=22, s=.95):
        house()
    doll('man', robe=TEAL, legs='walk', x=1.15, y=-.45, turn=68, s=.82, left=(-.44, .42, .8), right=(.44, -.5, .85))
    arrow(1.35, -.35, -1.25, -4)


@scene
def goingOut():
    ground(2.0, SAND)
    with at(-.15, .6):
        for x in (-1.0, 1.0):
            box(.95, .4, 2.12, x, 0, 0, mat(CREAM), .02)
        box(2.95, .4, .55, 0, 0, 2.1, mat(CREAM), .06), box(3.1, .55, .16, 0, 0, 2.62, mat(CLAY), .05)
        box(1.1, .1, 2.12, 0, .22, 0, mat('3A2A2C'), .01)
        with at(.52, -.2, turn=62):
            box(1.0, .1, 2.02, .5, 0, .02, mat(TEAL, 'wood'), .03)
    doll('man', robe=GOLD, legs='walk', x=-.3, y=-.25, turn=-22, s=.92, left=(-.44, .42, .8), right=(.44, -.5, .85))
    arrow(.95, -.75, -.95, -112)


# ---------------------------------------------------------------- the camera and the light
def shoot(name, out, size, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    S[name]()
    sc = bpy.context.scene
    objs = list(sc.objects)
    sc.render.engine = 'CYCLES'
    sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = 'CPU', samples, True
    sc.cycles.max_bounces, sc.cycles.seed = 5, 1
    sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.image_settings.file_format, sc.render.image_settings.color_mode = 'PNG', 'RGBA'
    sc.view_settings.view_transform, sc.view_settings.look = 'AgX', 'AgX - Punchy'
    sc.view_settings.exposure = .35
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (1, .96, .9, 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = .55
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in objs:
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        pts += [e.matrix_world @ v.co for v in me.vertices]
        e.to_mesh_clear()
    lo = Vector(min(p[i] for p in pts) for i in range(3))
    hi = Vector(max(p[i] for p in pts) for i in range(3))
    mid, reach = (lo + hi) / 2, (hi - lo).length
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 75
    high = {'on': 20, 'under': 12, 'behind': 24, 'inFront': 26, 'inside': 30, 'room': 30, 'sea': 20, 'city': 28, 'makkah': 26,
            'star': 6, 'moon': 6, 'sun': 6, 'dawn': 6, 'door': 8, 'pen': 5, 'key': 5}.get(name, 17)
    d = Vector((0, -math.cos(math.radians(high)), math.sin(math.radians(high))))
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.view_layer.update()
    where, _ = cam.camera_fit_coords(bpy.context.evaluated_depsgraph_get(), [c for p in pts for c in p])
    cam.location = where + d * (where - mid).length * .11

    def lamp(offset, energy, size_, color):
        a = bpy.data.lights.new('l', 'AREA')
        a.energy, a.size, a.color = energy * reach ** 2, size_ * reach, color
        o = bpy.data.objects.new('l', a)
        sc.collection.objects.link(o)
        o.location = mid + Vector(offset) * reach
        o.rotation_euler = (mid - o.location).to_track_quat('-Z', 'Y').to_euler()
    lamp((-1.0, -1.1, 1.5), 62, .7, (1, .89, .74))
    lamp((1.5, -.7, .6), 14, 1.2, (.8, .88, 1))
    lamp((.5, 1.4, 1.2), 34, .6, (1, .93, .84))
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=reach * 3)
    floor = put(bm, mat(WHITE), local=Matrix.Translation((mid.x, mid.y, lo.z - .002)))
    floor.is_shadow_catcher = True
    sc.render.filepath = f'{out}/{name}.png'
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    out, size, samples, *names = sys.argv[sys.argv.index('--') + 1:]
    unknown = set(names) - set(S)
    if unknown:
        sys.exit(f'no such picture: {sorted(unknown)}')
    for n in names or S:
        shoot(n, out, int(size), int(samples))
