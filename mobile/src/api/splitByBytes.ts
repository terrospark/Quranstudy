// SecureStore rejects values over ~2 KB and a Supabase session can exceed that,
// so each value is split across `<key>.0`, `<key>.1`, ... with a `<key>.n` count.
export const CHUNK_BYTES = 1800;

/** Splits on UTF-8 byte size, never inside a code point. */
export function splitByBytes(value: string, maxBytes = CHUNK_BYTES): string[] {
  const chunks: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of value) {
    const cp = ch.codePointAt(0) ?? 0;
    const size = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    if (bytes + size > maxBytes) {
      chunks.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  chunks.push(current);
  return chunks;
}
