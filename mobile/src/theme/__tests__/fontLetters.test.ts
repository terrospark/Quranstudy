import { brandCanDraw } from '../type';

// The project has no Node typings, so describe the few calls used here.
type Bytes = { readUInt16BE(at: number): number; readInt16BE(at: number): number; readUInt32BE(at: number): number; toString(encoding: string, from: number, to: number): string };
const fs = jest.requireActual('fs') as { readFileSync(file: string): Bytes };
const path = jest.requireActual('path') as { join(...p: string[]): string };
declare const __dirname: string;

const FACES = ['InstrumentSans-Regular', 'InstrumentSans-Medium', 'InstrumentSans-SemiBold', 'InstrumentSans-Bold', 'BricolageGrotesque-Bold'];

/** Every character code a TrueType file can draw, read from its format 4 character map. */
function codesIn(face: string): Set<number> {
  const file = fs.readFileSync(path.join(__dirname, '../../../assets/fonts', `${face}.ttf`));
  let cmap = 0;
  for (let i = 0; i < file.readUInt16BE(4); i++) {
    const entry = 12 + i * 16;
    if (file.toString('latin1', entry, entry + 4) === 'cmap') cmap = file.readUInt32BE(entry + 8);
  }
  const codes = new Set<number>();
  for (let i = 0; i < file.readUInt16BE(cmap + 2); i++) {
    const at = cmap + file.readUInt32BE(cmap + 4 + i * 8 + 4);
    if (file.readUInt16BE(at) !== 4) continue;
    const twice = file.readUInt16BE(at + 6);
    for (let s = 0; s < twice; s += 2) {
      const end = file.readUInt16BE(at + 14 + s);
      const start = file.readUInt16BE(at + 16 + twice + s);
      const delta = file.readUInt16BE(at + 16 + twice * 2 + s);
      const rangeAt = at + 16 + twice * 3 + s;
      const range = file.readUInt16BE(rangeAt);
      for (let code = start; code <= end && code !== 0xffff; code++) {
        const glyph = range === 0 ? (code + delta) & 0xffff : file.readUInt16BE(rangeAt + range + (code - start) * 2);
        if (glyph) codes.add(code);
      }
    }
  }
  return codes;
}

describe('the interface fonts and brandCanDraw agree', () => {
  it.each(FACES)('%s has every character brandCanDraw promises', (face) => {
    const codes = codesIn(face);
    expect(codes.size).toBeGreaterThan(200);
    const missing: string[] = [];
    // Whitespace has no shape to miss.
    for (let code = 0x21; code < 0xffff; code++) {
      const ch = String.fromCharCode(code);
      if (/\s/.test(ch) || (code >= 0xd800 && code <= 0xdfff)) continue;
      if (brandCanDraw(ch) && !codes.has(code)) missing.push(`U+${code.toString(16)}`);
    }
    expect(missing).toEqual([]);
  });

  it('draws the names of surahs, prayers and books without leaving the font', () => {
    for (const name of ['Al-Fātiḥah', 'Ḥiṣn al-Muslim', 'ʿIshāʾ', 'Aḍ-Ḍuḥā', 'Ṭā Hā', 'Ẓuhr', 'Consistent ✓']) expect(brandCanDraw(name)).toBe(true);
  });
});
