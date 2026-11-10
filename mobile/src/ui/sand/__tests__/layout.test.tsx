import React from 'react';
import { Text, View } from 'react-native';
import { render, renderHook } from '@testing-library/react-native';
import { useLayout } from '../useLayout';
import { Column } from '../Column';

let mockWidth = 1194;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 800, scale: 2, fontScale: 1 }),
}));

describe('useLayout', () => {
  it('tablet: 1194 wide gives a 608 column and 24 margins', async () => {
    mockWidth = 1194;
    const { result } = await renderHook(() => useLayout());
    expect(result.current).toEqual({ isTablet: true, columnWidth: 608, margin: 24, width: 1194 });
  });

  it('phone: 390 wide gives a 358 column and 16 margins', async () => {
    mockWidth = 390;
    const { result } = await renderHook(() => useLayout());
    expect(result.current).toEqual({ isTablet: false, columnWidth: 358, margin: 16, width: 390 });
  });

  it('a narrow tablet never exceeds width minus margins', async () => {
    mockWidth = 800;
    const { result } = await renderHook(() => useLayout());
    expect(result.current.isTablet).toBe(true);
    expect(result.current.columnWidth).toBe(608);
  });

  it('767 is still a phone', async () => {
    mockWidth = 767;
    const { result } = await renderHook(() => useLayout());
    expect(result.current).toEqual({ isTablet: false, margin: 16, columnWidth: 735, width: 767 });
  });

  it('768 is the first tablet width', async () => {
    mockWidth = 768;
    const { result } = await renderHook(() => useLayout());
    expect(result.current).toEqual({ isTablet: true, margin: 24, columnWidth: 608, width: 768 });
  });
});

describe('Column', () => {
  it('Column centres its content and wide uses the full width', async () => {
    mockWidth = 1194;
    const { getByTestId, rerender } = await render(
      <View>
        <Column>
          <Text testID="c">x</Text>
        </Column>
      </View>,
    );
    const flat = (id: string) => Object.assign({}, ...[getByTestId(id).parent!.props.style].flat(5));
    expect(getByTestId('c').parent!.props.style).toBeDefined();
    const style = flat('c');
    expect(style.width).toBe(608);
    expect(style.alignSelf).toBe('center');
    await rerender(
      <View>
        <Column wide>
          <Text testID="c">x</Text>
        </Column>
      </View>,
    );
    expect(flat('c').width).toBe(1194 - 48);
  });
});
