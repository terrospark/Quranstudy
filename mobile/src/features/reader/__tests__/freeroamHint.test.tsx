/**
 * Tapping an ayah on Mushaf Scroll finishes the first Reader hint ("Tap any ayah"), the same as on
 * the paged surface. The list is a stand-in; the test takes the page element it would draw.
 */
import type { ComponentProps } from 'react';
import { act, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useChapters, useVersesByPage } from '../../../api/queries';
import { resetAllHints, useHints } from '../../hints';
import { FreeroamReader } from '../FreeroamReader';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: true, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('../../../api/queries', () => ({
  useChapters: jest.fn(),
  useVersesByPage: jest.fn(),
  prefetchAdjacentPages: jest.fn(),
  versesByPageQuery: (page: number) => ({ queryKey: ['page', page] }),
}));
jest.mock('../mushafPages', () => ({ ...jest.requireActual('../mushafPages'), groupMushafPages: jest.fn(() => []) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// The header names the surah; capture what it is told.
const mockHeaderNames: string[] = [];
jest.mock('../freeroam/FreeroamHeader', () => ({
  FreeroamHeader: (p: { chapterName: string }) => {
    mockHeaderNames.push(p.chapterName);
    return null;
  },
}));

// ---- a FlashList stand-in that keeps its props, so the test can draw one page by hand ----------
type PageProps = { onVersePress: (verseKey: string, pageY?: number) => void };
type ListProps = { renderItem: (info: { item: number; index: number }) => { props: PageProps } };
let mockListProps: ListProps | null = null;
jest.mock('@shopify/flash-list', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  return {
    // eslint-disable-next-line react/display-name
    FlashList: React.forwardRef((props: ListProps, ref: unknown) => {
      mockListProps = props;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('react').useImperativeHandle(ref, () => ({
        getLayout: (i: number) => ({ y: i * 1000, height: 1000, isHeightMeasured: true }),
        getFirstItemOffset: () => 163,
        getFirstVisibleIndex: () => 0,
        scrollToOffset: jest.fn(),
        scrollToIndex: jest.fn(),
      }));
      return null;
    }),
  };
});

const base = {
  chapter: 18, script: 'uthmani', tajweed: false, fontScale: 1, readerStyle: 'classic', highlightStyle: 'box',
  startingVerseKey: null, bottom: 80, onClose: jest.fn(), onOpenMap: jest.fn(), onSwitchLayout: jest.fn(),
} as unknown as ComponentProps<typeof FreeroamReader>;

describe('Mushaf Scroll: tapping an ayah', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockListProps = null;
    resetAllHints();
    (useChapters as jest.Mock).mockReturnValue({ data: [] });
    (useVersesByPage as jest.Mock).mockReturnValue({ data: [{}] });
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('records "Tap any ayah" as done', async () => {
    await render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
        <FreeroamReader {...base} />
      </SafeAreaProvider>,
    );
    const page = mockListProps!.renderItem({ item: 293, index: 0 });
    expect(useHints.getState().done).not.toContain('reader.ayah');
    await act(async () => {
      page.props.onVersePress('18:1', 100);
    });
    expect(useHints.getState().done).toContain('reader.ayah');
  });
});
