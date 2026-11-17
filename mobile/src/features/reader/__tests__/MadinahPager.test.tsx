import React from 'react';
import { act, render } from '@testing-library/react-native';
import { MadinahPager } from '../MadinahPager';
import { pageForRtlIndex, pageForRtlOffset } from '../pageIndex';

const mockFlatListRender = jest.fn();
const mockScrollToOffset = jest.fn();
const mockPrefetchQuery = jest.fn().mockResolvedValue(undefined);
const mockImagePrefetch = jest.fn().mockResolvedValue(true);
let mockLatestFlatListProps: Record<string, any> | null = null;

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('react-native', () => {
  const ReactModule = jest.requireActual('react');
  const Native = jest.requireActual('react-native');
  const FlatList = ReactModule.forwardRef((props: any, ref: any) => {
    mockFlatListRender();
    mockLatestFlatListProps = props;
    ReactModule.useImperativeHandle(ref, () => ({ scrollToOffset: mockScrollToOffset }), []);
    const firstIndex = Math.max(0, props.initialScrollIndex - 2);
    const rows = Array.from({ length: 5 }, (_, relativeIndex) => {
      const index = firstIndex + relativeIndex;
      return props.renderItem({ item: index, index });
    });
    return ReactModule.createElement(Native.View, { testID: props.testID }, ...rows);
  });
  const Image = Object.assign(
    (props: Record<string, unknown>) => ReactModule.createElement(Native.View, props),
    { prefetch: mockImagePrefetch },
  );
  return new Proxy(Native, {
    get(target, property, receiver) {
      if (property === 'FlatList') return FlatList;
      if (property === 'Image') return Image;
      if (property === 'useWindowDimensions') {
        return () => ({ width: 390, height: 844, scale: 3, fontScale: 1 });
      }
      return Reflect.get(target, property, receiver);
    },
  });
});

jest.mock('react-native-reanimated', () => {
  const Native = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View: Native.View },
    useSharedValue: (value: number) => ({ value }),
    useAnimatedScrollHandler: (handler: (event: unknown) => void) => handler,
    useAnimatedStyle: () => ({}),
  };
});

jest.mock('@tanstack/react-query', () => ({
  useQuery: (query: { queryKey: unknown[] }) => query.queryKey[0] === 'verses-by-page'
    ? { data: [] }
    : { data: { lines: Array.from({ length: 15 }, () => ({ top: 0, bottom: 1, left: 0, right: 1 })) } },
  useQueryClient: () => ({ prefetchQuery: mockPrefetchQuery }),
}));

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../api/client', () => ({ api: jest.fn() }));
jest.mock('../../../api/queries', () => ({
  versesByPageQuery: (page: number) => ({ queryKey: ['verses-by-page', page] }),
}));
jest.mock('../../../audio/player', () => ({
  usePlayer: (selector: (state: Record<string, unknown>) => unknown) =>
    selector({ chapter: null, verseKey: null, word: null }),
}));
jest.mock('../../../theme/theme', () => ({ useJariya: () => ({}) }));
jest.mock('../userHighlights', () => ({
  useUserHighlights: (selector: (state: Record<string, unknown>) => unknown) =>
    selector({ words: [], ayahs: [] }),
}));
jest.mock('../readerSettings', () => ({
  useReaderSettings: (selector: (state: Record<string, unknown>) => unknown) =>
    selector({ readerStyle: 'classic', highlightStyle: 'box', glowColour: 'accent' }),
}));
jest.mock('../highlight', () => ({
  markStyle: () => ({ band: {}, word: {} }),
  verseHighlight: () => ({ word: 'gold', accent: 'gold' }),
}));

describe('MadinahPager rendering feedback', () => {
  beforeEach(() => {
    mockFlatListRender.mockClear();
    mockScrollToOffset.mockClear();
    mockPrefetchQuery.mockClear();
    mockImagePrefetch.mockClear();
    mockLatestFlatListProps = null;
  });

  it('keeps visible-page layout and image-load updates local instead of rerendering the list', async () => {
    const pageChanged = jest.fn();
    const view = await render(
      <MadinahPager
        initialPage={50}
        requestedPage={null}
        clearPageJumpRequest={jest.fn()}
        chapters={[]}
        playingPage={null}
        isPlaying={false}
        pageChanged={pageChanged}
        toggleChrome={jest.fn()}
        chromeHidden={false}
      />,
    );
    expect(mockFlatListRender).toHaveBeenCalledTimes(1);
    const stableRenderItem = mockLatestFlatListProps?.renderItem;
    const onScrollBeginDrag = mockLatestFlatListProps?.onScrollBeginDrag;
    const onMomentumScrollEnd = mockLatestFlatListProps?.onMomentumScrollEnd;
    expect(onScrollBeginDrag).toBeDefined();
    expect(onMomentumScrollEnd).toBeDefined();
    expect(mockLatestFlatListProps?.inverted).toBe(true);
    [0, 1, 299, 603].forEach((index) => {
      const itemLayout = mockLatestFlatListProps?.getItemLayout(null, index);
      expect(pageForRtlOffset(itemLayout.offset, 390)).toBe(pageForRtlIndex(index));
    });

    const frames = view.getAllByTestId(/^mushaf-frame-/);
    const images = frames.map((frame) => {
      const page = frame.props.testID.replace('mushaf-frame-', '');
      return view.getByTestId(`mushaf-scan-${page}`);
    });
    await act(async () => {
      frames.forEach((frame) => frame.props.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 720 } },
      }));
      images.forEach((image) => image.props.onLoad({
        nativeEvent: { source: { width: 1200, height: 1900 } },
      }));
    });

    // Repeated native callbacks with unchanged dimensions are no-ops, not fresh shared objects.
    const updatedFrames = view.getAllByTestId(/^mushaf-frame-/);
    await act(async () => {
      updatedFrames.forEach((frame) => frame.props.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 720 } },
      }));
    });

    expect(mockFlatListRender).toHaveBeenCalledTimes(1);
    expect(mockScrollToOffset).not.toHaveBeenCalled();

    await act(async () => {
      onScrollBeginDrag();
      onMomentumScrollEnd({
        nativeEvent: { contentOffset: { x: 50 * 390, y: 0 } },
      });
    });

    expect(pageChanged).toHaveBeenCalledWith(51);
    expect(mockScrollToOffset).not.toHaveBeenCalled();
    expect(mockFlatListRender).toHaveBeenCalledTimes(2);
    expect(mockLatestFlatListProps?.renderItem).toBe(stableRenderItem);
  });
});
