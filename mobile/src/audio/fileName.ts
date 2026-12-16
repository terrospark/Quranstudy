/** Stable, filesystem-safe filename derived from the provider URL. */
export function fileNameForUrl(url: string): string {
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let i = 0; i < url.length; i += 1) {
    const char = url.charCodeAt(i);
    first = Math.imul(first ^ char, 0x01000193);
    second = Math.imul(second ^ char, 0x85ebca6b);
  }
  return `ayah-${(first >>> 0).toString(16)}${(second >>> 0).toString(16)}.mp3`;
}
