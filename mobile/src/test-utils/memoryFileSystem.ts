/**
 * An `expo-file-system` kept in memory, for `jest.mock('expo-file-system', …)`. `disk` maps a path
 * to what was written and when, so a test can age a file, damage it, or fill the phone.
 */
export interface MemoryFile { content: string; modified: number }

export const disk = new Map<string, MemoryFile>();
export const phone = { full: false };

const join = (parts: unknown[]) => parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');

export class File {
  uri: string;
  constructor(...parts: unknown[]) { this.uri = join(parts); }
  get name() { return this.uri.slice(this.uri.lastIndexOf('/') + 1); }
  get exists() { return disk.has(this.uri); }
  get modificationTime() { return disk.get(this.uri)?.modified ?? null; }
  async text() { return disk.get(this.uri)!.content; }
  async write(content: string) {
    if (phone.full) throw new Error('No space left on device');
    disk.set(this.uri, { content, modified: Date.now() });
  }
  async move(to: File) {
    disk.set(to.uri, disk.get(this.uri)!);
    disk.delete(this.uri);
  }
  delete() {
    if (!disk.delete(this.uri)) throw new Error('No such file');
  }
}

export class Directory {
  uri: string;
  constructor(...parts: unknown[]) { this.uri = join(parts); }
  exists = true;
  create() {}
  list() { return [...disk.keys()].filter((k) => k.startsWith(`${this.uri}/`)).map((k) => new File(k)); }
}

export const Paths = { cache: 'cache' };
