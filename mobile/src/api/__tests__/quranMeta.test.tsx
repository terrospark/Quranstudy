import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { api } from '../client';
import { parseChapters, parseJuzs, useChapters, useJuzs } from '../queries';
import quranMeta from '../quranMeta.json';

jest.mock('../client', () => ({ ...jest.requireActual('../client'), api: jest.fn(() => new Promise(() => {})) }));

describe('the surah and juz lists shipped with the app', () => {
  it('hold every surah and every juz', () => {
    const chapters = parseChapters(quranMeta);
    expect(chapters.map((c) => c.id)).toEqual(Array.from({ length: 114 }, (_, i) => i + 1));
    expect(chapters[0]).toMatchObject({ nameSimple: 'Al-Fatihah', versesCount: 7, firstPage: 1 });
    expect(chapters[1]).toMatchObject({ nameSimple: 'Al-Baqarah', versesCount: 286, firstPage: 2 });
    expect(chapters.reduce((n, c) => n + c.versesCount, 0)).toBe(6236);
    expect(parseJuzs(quranMeta).map((j) => j.number)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });

  it('are on screen at once, with the server still to answer', async () => {
    // No garbage-collection timers, which would keep Jest open after the test.
    const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const chapters = await renderHook(() => useChapters(), { wrapper });
    const juzs = await renderHook(() => useJuzs(), { wrapper });
    expect(chapters.result.current.data).toHaveLength(114);
    expect(juzs.result.current.data).toHaveLength(30);
    // The shipped copy counts as old, so the server's copy is asked for in the background.
    expect(api).toHaveBeenCalledWith('/v1/content/chapters?language=en');
  });
});
