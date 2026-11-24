import { cacheAlQuranCloudAudio } from '../alQuranCloudCache';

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
      this.uri = `file:///cache/${String(parts.at(-1))}`;
      const existing = mockFiles.get(this.uri);
      if (existing) return existing as this;
      mockFiles.set(this.uri, this);
    }
  }

  return {
    File: MockFile,
    Directory: MockDirectory,
    Paths: { cache: 'file:///cache' },
  };
});

beforeEach(() => {
  mockDownloadFileAsync.mockReset();
  mockFiles.clear();
  mockDownloadFileAsync.mockImplementation(async (_url: string, destination: { exists: boolean; size: number }) => {
    destination.exists = true;
    destination.size = 2048;
    return destination;
  });
});

describe('AlQuranCloud local audio cache', () => {
  it('downloads an approved ayah file once and reuses the cached file', async () => {
    const url = 'https://cdn.islamic.network/quran/audio/192/ar.abdullahbasfar/1.mp3';

    const first = await cacheAlQuranCloudAudio(url);
    const second = await cacheAlQuranCloudAudio(url);

    expect(first).toMatch(/^file:\/\/\/cache\/ayah-[a-f0-9]+\.mp3$/);
    expect(second).toBe(first);
    expect(mockDownloadFileAsync).toHaveBeenCalledTimes(1);
    expect(mockDownloadFileAsync).toHaveBeenCalledWith(url, expect.anything(), { idempotent: true });
  });

  it('shares one in-flight download for concurrent playback requests', async () => {
    let finish: ((file: { exists: boolean; size: number; uri: string }) => void) | undefined;
    mockDownloadFileAsync.mockImplementationOnce(
      (_url: string, destination: { exists: boolean; size: number; uri: string }) =>
        new Promise((resolve) => {
          finish = (file) => {
            destination.exists = true;
            destination.size = 2048;
            resolve(file);
          };
        }),
    );
    const url = 'https://cdn.islamic.network/quran/audio/128/ar.mahermuaiqly/2.mp3';

    const first = cacheAlQuranCloudAudio(url);
    const second = cacheAlQuranCloudAudio(url);
    await Promise.resolve();
    const file = [...mockFiles.values()][0];
    if (!finish || !file) throw new Error('Expected the download to start');
    finish(file);

    await expect(Promise.all([first, second])).resolves.toEqual([file.uri, file.uri]);
    expect(mockDownloadFileAsync).toHaveBeenCalledTimes(1);
  });

  it('rejects URLs outside the AlQuranCloud audio CDN', async () => {
    await expect(cacheAlQuranCloudAudio('https://example.com/quran/audio/1.mp3')).rejects.toThrow(
      'Invalid AlQuranCloud audio URL',
    );
    expect(mockDownloadFileAsync).not.toHaveBeenCalled();
  });

  it('removes a partial file when the download fails', async () => {
    const url = 'https://cdn.islamic.network/quran/audio/128/ar.mahermuaiqly/3.mp3';
    mockDownloadFileAsync.mockImplementationOnce(async (_url: string, destination: { exists: boolean; size: number }) => {
      destination.exists = true;
      destination.size = 12;
      throw new Error('network failed');
    });

    await expect(cacheAlQuranCloudAudio(url)).rejects.toThrow('network failed');
    expect([...mockFiles.values()][0]?.delete).toHaveBeenCalled();
  });
});
