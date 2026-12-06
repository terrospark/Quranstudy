/** Edit distance (insert, delete, substitute; each costs 1) between two symbol strings. */
export function levenshtein(a: string, b: string): number {
  return prefixDistances(a, b, a.length)[a.length]!;
}

/**
 * Edit distance from `target` to every prefix of `text` up to `maxLength` symbols, in one pass:
 * `out[L] = levenshtein(text.slice(0, L), target)` for L = 0 … min(maxLength, text.length).
 * Cost is |target| × maxLength, so callers bound `maxLength`. (Symbols are single UTF-16 units.)
 */
export function prefixDistances(text: string, target: string, maxLength: number): Int32Array {
  return distances(text, target, maxLength, false);
}

/**
 * Like `prefixDistances`, but to the closest *beginning* of `target`:
 * `out[L] = min over b of levenshtein(text.slice(0, L), target.slice(0, b))` (a word begun and dropped).
 */
export function prefixToPrefixDistances(text: string, target: string, maxLength: number): Int32Array {
  return distances(text, target, maxLength, true);
}

function distances(text: string, target: string, maxLength: number, anyPrefix: boolean): Int32Array {
  const width = Math.min(maxLength, text.length);
  // row[L] = distance from target[0:j] to text[0:L], built one target symbol (j) at a time.
  let row = new Int32Array(width + 1);
  let next = new Int32Array(width + 1);
  for (let L = 0; L <= width; L++) row[L] = L;
  const best = anyPrefix ? row.slice() : null;
  for (let j = 1; j <= target.length; j++) {
    next[0] = j;
    const symbol = target.charCodeAt(j - 1);
    for (let L = 1; L <= width; L++) {
      const substitute = row[L - 1]! + (text.charCodeAt(L - 1) === symbol ? 0 : 1);
      const del = row[L]! + 1;
      const ins = next[L - 1]! + 1;
      next[L] = substitute < del ? (substitute < ins ? substitute : ins) : del < ins ? del : ins;
    }
    [row, next] = [next, row];
    if (best) for (let L = 0; L <= width; L++) if (row[L]! < best[L]!) best[L] = row[L]!;
  }
  return best ?? row;
}

/** The smallest entry: the distance from `target` to the closest prefix of `text`. */
export function minPrefixDistance(text: string, target: string): number {
  return Math.min(...prefixDistances(text, target, text.length));
}
