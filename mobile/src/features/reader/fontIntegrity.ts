/**
 * Checks that a downloaded font file is whole before it is used to draw the Quran.
 *
 * A page font that was cut short or damaged on the way down can still register and then draw
 * missing or wrong glyphs. Every table in a TrueType / OpenType file carries its own checksum, so
 * the file can be verified with no reference copy and no extra dependency.
 */

const SFNT_VERSIONS = new Set([0x00010000, 0x4f54544f /* OTTO */, 0x74727565 /* true */]);
const HEAD_TAG = 0x68656164;
const HEADER_BYTES = 12;
const RECORD_BYTES = 16;

function u32(bytes: Uint8Array, at: number): number {
  return ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0;
}

/** Sum of the table's big-endian 32-bit words, the last one padded with zeros. */
function tableSum(bytes: Uint8Array, offset: number, length: number, skipWordAt: number): number {
  let sum = 0;
  const end = offset + length;
  for (let at = offset; at < end; at += 4) {
    if (at === skipWordAt) continue;
    const word = at + 4 <= end
      ? u32(bytes, at)
      : (((bytes[at] ?? 0) << 24) | ((at + 1 < end ? bytes[at + 1]! : 0) << 16) | ((at + 2 < end ? bytes[at + 2]! : 0) << 8)) >>> 0;
    sum = (sum + word) >>> 0;
  }
  return sum;
}

/** True when `bytes` is a complete font: a known header, every table inside the file, every checksum right. */
export function isIntactFont(bytes: Uint8Array): boolean {
  if (bytes.length < HEADER_BYTES) return false;
  if (!SFNT_VERSIONS.has(u32(bytes, 0))) return false;
  const tableCount = (bytes[4]! << 8) | bytes[5]!;
  if (tableCount === 0 || HEADER_BYTES + tableCount * RECORD_BYTES > bytes.length) return false;

  for (let i = 0; i < tableCount; i += 1) {
    const record = HEADER_BYTES + i * RECORD_BYTES;
    const tag = u32(bytes, record);
    const expected = u32(bytes, record + 4);
    const offset = u32(bytes, record + 8);
    const length = u32(bytes, record + 12);
    if (offset + length > bytes.length) return false;
    // The head table stores a whole-file adjustment in its third word, which is left out of its own sum.
    const sum = tableSum(bytes, offset, length, tag === HEAD_TAG ? offset + 8 : -1);
    if (sum !== expected) return false;
  }
  return true;
}
