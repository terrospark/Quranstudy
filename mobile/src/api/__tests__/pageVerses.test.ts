import { QueryClient } from '@tanstack/react-query';
import { api } from '../client';
import { versesByPageQuery } from '../queries';
import { readCachedPageVerses, writeCachedPageVerses } from '../../features/reader/qcfFont';

jest.mock('../client', () => ({
  ...jest.requireActual('../client'),
  api: jest.fn(),
}));
jest.mock('../../features/reader/qcfFont', () => ({
  readCachedPageVerses: jest.fn(),
  writeCachedPageVerses: jest.fn(),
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
    (readCachedPageVerses as jest.Mock).mockResolvedValue(saved);
    await expect(fetchPage(1)).resolves.toBe(saved);
    expect(api).not.toHaveBeenCalled();
  });

  it('asks the server when nothing is saved, and saves what it gets', async () => {
    (readCachedPageVerses as jest.Mock).mockResolvedValue(null);
    (api as jest.Mock).mockResolvedValue({ verses: [], pagination: { next_page: null } });
    await fetchPage(2);
    expect(api).toHaveBeenCalledTimes(1);
    expect(writeCachedPageVerses).toHaveBeenCalledWith(2, 20, expect.any(Array), null);
  });
});
