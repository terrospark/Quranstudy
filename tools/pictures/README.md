# Lesson pictures

The pictures in Learn, Level 1 (ADR 0030) are one small toy village, described in `village.py` and
drawn by Blender. Nothing is edited by hand: change the scene, draw it again, export it.

Needs Blender 4.5 LTS (the portable download is enough) and ImageMagick 7.

```bash
# from the repo root; leave the names out to draw all of them (about 15 minutes on a 4-core laptop)
mkdir -p /tmp/pictures
blender -b -t 4 -P tools/pictures/village.py -- /tmp/pictures 400 24 house door
sh tools/pictures/export.sh /tmp/pictures mobile/assets/pictures 400
```

For a quick look while you work, use `220 12` in place of `400 24`.

Rules for every scene:

- People are wooden dolls without faces. No prophet, angel or Quran text is ever drawn.
- No writing of any kind, in any language: the picture must not give the word away or teach a wrong one.
- The meant thing is gold, or stands on the gold spot, when a scene has more than one.
- It must read at 80 points, on the light and the dark background.
- Nothing is copied from the readers or from anywhere else.

A new picture also needs its line in `mobile/src/features/grammar/pictures/index.tsx` and its words in
`shared/strings`. `pictures.test.ts` fails when a scene, a file and a name do not match.
