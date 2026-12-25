import { QueryClient } from '@tanstack/react-query';
import { api } from '../client';
import { fetchPage as fetchPageFromApi } from '../pageVerses';
import { versesByPageQuery } from '../queries';
import { readPage, writePage } from '../../quran/pageFiles';
import { useReaderSettings } from '../../features/reader/readerSettings';

jest.mock('../client', () => ({
  ...jest.requireActual('../client'),
  api: jest.fn(),
}));
jest.mock('../../quran/pageFiles', () => ({
  ...jest.requireActual('../../quran/pageFiles'),
  readPage: jest.fn(),
  writePage: jest.fn(),
}));

let client: QueryClient;
// The page query keeps its own 30-minute gcTime, so clear the client or Jest never exits.
const fetchPage = (page: number) => client.fetchQuery(versesByPageQuery(page));

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => client.clear());

describe('a printed page', () => {
  it('opens from the copy saved on the phone without asking the server', async () => {
    const saved = [{ verseKey: '1:1' }];
    (readPage as jest.Mock).mockResolvedValue(saved);
    await expect(fetchPage(1)).resolves.toBe(saved);
    expect(api).not.toHaveBeenCalled();
  });

  it('asks the server when nothing is saved, and saves what it gets', async () => {
    (readPage as jest.Mock).mockResolvedValue(null);
    (api as jest.Mock).mockResolvedValue({ verses: [], pagination: { next_page: null } });
    await fetchPage(2);
    expect(api).toHaveBeenCalledTimes(1);
    expect(writePage).toHaveBeenCalledWith(2, 20, expect.any(Array), null);
  });

  it('counts as synced only when every part of the answer says so', async () => {
    const part = (synced: unknown, next: number | null) => ({ verses: [], pagination: { next_page: next }, ...(synced === undefined ? {} : { synced }) });
    (api as jest.Mock).mockResolvedValueOnce(part(true, 2)).mockResolvedValueOnce(part(true, null));
    await expect(fetchPageFromApi(3, 20)).resolves.toMatchObject({ synced: true });
    (api as jest.Mock).mockResolvedValueOnce(part(true, 2)).mockResolvedValueOnce(part(undefined, null));
    await expect(fetchPageFromApi(3, 20)).resolves.toMatchObject({ synced: false });
    (api as jest.Mock).mockResolvedValueOnce(part('true', null));
    await expect(fetchPageFromApi(3, 20)).resolves.toMatchObject({ synced: false });
  });

  // Only the Learner's own translation is saved, so a screen that names none must not ask for another.
  it("opens the Learner's own translation when the screen names none", async () => {
    const before = useReaderSettings.getState().translationId;
    useReaderSettings.setState({ translationId: 32 });
    try {
      (readPage as jest.Mock).mockImplementation(async (_page: number, translationId: number) =>
        translationId === 32 ? [{ verseKey: '1:1' }] : null);
      await expect(fetchPage(1)).resolves.toEqual([{ verseKey: '1:1' }]);
      expect(api).not.toHaveBeenCalled();
    } finally {
      useReaderSettings.setState({ translationId: before });
    }
  });
});
