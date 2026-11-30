/**
 * Minimal, dependency-free TrueType reader for auditing the bundled Mushaf font.
 *
 * It reads only what glyph coverage needs: the `cmap` table (codepoint -> glyph id) and
 * `head`/`maxp`/`loca`/`glyf` (whether a glyph has real outlines). Used by
 * `scripts/audit-mushaf-font.mjs` and by the font-coverage Jest test. Not a general font parser.
 */
const fs = require('node:fs');

function tableDirectory(buf) {
  const count = buf.readUInt16BE(4);
  const tables = Object.create(null);
  for (let i = 0; i < count; i++) {
    const o = 12 + i * 16;
    const tag = buf.toString('latin1', o, o + 4);
    tables[tag] = {
      offset: buf.readUInt32BE(o + 8),
      length: buf.readUInt32BE(o + 12),
    };
  }
  return tables;
}

/** Prefer the Windows Unicode subtable; fall back to Mac/Unicode, then symbol. */
function subtableRank(platform, encoding) {
  if (platform === 3 && (encoding === 10 || encoding === 1)) return 4;
  if (platform === 0) return 3;
  if (platform === 3) return 2;
  return 1;
}

function readCmap(buf, cmapOffset) {
  const count = buf.readUInt16BE(cmapOffset + 2);
  let best = { rank: -1, map: new Map(), formats: [] };
  for (let i = 0; i < count; i++) {
    const rec = cmapOffset + 4 + i * 8;
    const platform = buf.readUInt16BE(rec);
    const encoding = buf.readUInt16BE(rec + 2);
    const sub = cmapOffset + buf.readUInt32BE(rec + 4);
    const format = buf.readUInt16BE(sub);
    best.formats.push(`${platform}.${encoding}:${format}`);
    const map = new Map();
    if (format === 4) {
      const segX2 = buf.readUInt16BE(sub + 6);
      const seg = segX2 / 2;
      const ends = [];
      for (let j = 0; j < seg; j++) ends.push(buf.readUInt16BE(sub + 14 + j * 2));
      const startsAt = sub + 16 + segX2;
      const starts = [];
      const deltas = [];
      const rangeOffsets = [];
      for (let j = 0; j < seg; j++) {
        starts.push(buf.readUInt16BE(startsAt + j * 2));
        deltas.push(buf.readInt16BE(startsAt + 2 * seg + j * 2));
        rangeOffsets.push(buf.readUInt16BE(startsAt + 4 * seg + j * 2));
      }
      for (let j = 0; j < seg; j++) {
        if (starts[j] === 0xffff) continue;
        for (let cp = starts[j]; cp <= ends[j]; cp++) {
          let glyph;
          if (rangeOffsets[j] === 0) {
            glyph = (cp + deltas[j]) & 0xffff;
          } else {
            const at = startsAt + 6 * seg + rangeOffsets[j] + 2 * (cp - starts[j]);
            glyph = buf.readUInt16BE(at);
            if (glyph) glyph = (glyph + deltas[j]) & 0xffff;
          }
          map.set(cp, glyph);
        }
      }
    } else if (format === 12) {
      const groups = buf.readUInt32BE(sub + 12);
      for (let g = 0; g < groups; g++) {
        const at = sub + 16 + g * 12;
        const start = buf.readUInt32BE(at);
        const end = buf.readUInt32BE(at + 4);
        const startGlyph = buf.readUInt32BE(at + 8);
        for (let cp = start; cp <= Math.min(end, 0x10ffff); cp++) {
          map.set(cp, startGlyph + (cp - start));
        }
      }
    } else if (format === 6) {
      const first = buf.readUInt16BE(sub + 6);
      const entries = buf.readUInt16BE(sub + 8);
      for (let k = 0; k < entries; k++) {
        map.set(first + k, buf.readUInt16BE(sub + 10 + k * 2));
      }
    }
    const rank = subtableRank(platform, encoding);
    if (rank > best.rank) best = { rank, map, formats: best.formats };
  }
  return best;
}

/** Number of contours in a glyph: 0 = empty, -1 = composite, >0 = simple outlines. */
function glyphContours(buf, tables, gid) {
  const numGlyphs = buf.readUInt16BE(tables.maxp.offset + 4);
  if (gid >= numGlyphs) return null;
  const long = buf.readInt16BE(tables.head.offset + 50) === 1;
  const at = (g) =>
    long
      ? tables.loca.offset + g * 4
      : tables.loca.offset + g * 2;
  const readOffset = (g) => (long ? buf.readUInt32BE(at(g)) : buf.readUInt16BE(at(g)) * 2);
  const start = readOffset(gid);
  const end = readOffset(gid + 1);
  if (end <= start) return 0;
  return buf.readInt16BE(tables.glyf.offset + start);
}

/** The feature tags declared in a GSUB/GPOS FeatureList (authoritative, unlike a byte scan). */
function featureTags(buf, tables, table) {
  const base = tables[table].offset;
  const featureList = base + buf.readUInt16BE(base + 6);
  const count = buf.readUInt16BE(featureList);
  const tags = [];
  for (let i = 0; i < count; i++) {
    tags.push(buf.toString('latin1', featureList + 2 + i * 6, featureList + 6 + i * 6));
  }
  return tags;
}

function readFont(path) {
  const buf = fs.readFileSync(path);
  const tables = tableDirectory(buf);
  const cmap = readCmap(buf, tables.cmap.offset);
  return {
    buf,
    tables,
    map: cmap.map,
    formats: cmap.formats,
    features(table) {
      return featureTags(buf, tables, table);
    },
    contours(gid) {
      return glyphContours(buf, tables, gid);
    },
    /** True when cp has a glyph id whose outline is not empty. */
    covers(cp) {
      const gid = cmap.map.get(cp);
      return gid !== undefined && gid !== 0 && glyphContours(buf, tables, gid) !== 0;
    },
  };
}

module.exports = { readFont, tableDirectory, readCmap, glyphContours, featureTags };
