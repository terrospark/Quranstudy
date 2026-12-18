import { saveDhikrAudio, savedDhikrAudio } from '../audioFiles';

const mockDownloadFileAsync = jest.fn();
const mockFiles = new Map<string, { exists: boolean; size: number; uri: string; delete: jest.Mock }>();

jest.mock('expo-file-system', () => {
  class MockDirectory {
    exists = true;
    create = jest.fn();
  }
  class MockFile {
    static downloadFileAsync = mockDownloadFileAsync;
    exists = false;
    size = 0;
    uri: string;
    delete = jest.fn(() => {
      this.exists = false;
      this.size = 0;
    });
    constructor(...parts: unknown[]) {
      this.uri = `file:///documents/${String(parts.at(-1))}`;
      const existing = mockFiles.get(this.uri);
      if (existing) return existing as this;
      mockFiles.set(this.uri, this);
    }
  }
  return { File: MockFile, Directory: MockDirectory, Paths: { document: 'file:///documents' } };
});

const URL75 = 'https://audio.example.org/hisn/75.mp3';

beforeEach(() => {
  mockDownloadFileAsync.mockReset();
  mockFiles.clear();
});

it('downloads a recording once, then offers the saved file', async () => {
  mockDownloadFileAsync.mockImplementation(async (_url: string, file: { exists: boolean; size: number }) => {
    file.exists = true;
    file.size = 1000;
    return file;
  });
  expect(savedDhikrAudio(75)).toBeNull();
  await expect(saveDhikrAudio(75, URL75)).resolves.toBe('file:///documents/75.mp3');
  expect(savedDhikrAudio(75)).toBe('file:///documents/75.mp3');
  await saveDhikrAudio(75, URL75);
  expect(mockDownloadFileAsync).toHaveBeenCalledTimes(1);
});

it('does not offer a file still downloading, and downloads it once for two asks', async () => {
  let finish: () => void = () => undefined;
  mockDownloadFileAsync.mockImplementation(
    (_url: string, file: { exists: boolean; size: number }) =>
      new Promise((resolve) => {
        finish = () => {
          file.exists = true;
          file.size = 10;
          resolve(file);
        };
      }),
  );
  const a = saveDhikrAudio(1, 'https://audio.example.org/hisn/1.mp3');
  const b = saveDhikrAudio(1, 'https://audio.example.org/hisn/1.mp3');
  expect(savedDhikrAudio(1)).toBeNull();
  finish();
  await expect(Promise.all([a, b])).resolves.toEqual(['file:///documents/1.mp3', 'file:///documents/1.mp3']);
  expect(mockDownloadFileAsync).toHaveBeenCalledTimes(1);
});

it('removes a failed or empty download so the next play tries again', async () => {
  mockDownloadFileAsync.mockImplementation(async (_url: string, file: unknown) => file);
  await expect(saveDhikrAudio(2, 'https://audio.example.org/hisn/2.mp3')).rejects.toThrow('incomplete');
  expect(mockFiles.get('file:///documents/2.mp3')?.delete).toHaveBeenCalled();
  expect(savedDhikrAudio(2)).toBeNull();
});

it('refuses an address that is not https', async () => {
  await expect(saveDhikrAudio(3, 'http://audio.example.org/hisn/3.mp3')).rejects.toThrow('https');
  expect(mockDownloadFileAsync).not.toHaveBeenCalled();
});
