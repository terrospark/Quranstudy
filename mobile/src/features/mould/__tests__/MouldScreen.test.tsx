import { fireEvent, render, screen } from '@testing-library/react-native';
import { MouldScreen } from '../MouldScreen';
import { MOULDS, ROOTS, pour } from '../moulds';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

describe('MouldScreen', () => {
  it('pours the chosen root into the chosen mould', async () => {
    await render(<MouldScreen />);
    expect(screen.getByTestId('mould-meaning')).toHaveTextContent(pour(ROOTS[0]!, MOULDS[0]!).meaning);
    await fireEvent.press(screen.getByTestId('mould-root-2'));
    await fireEvent.press(screen.getByTestId('mould-mould-place'));
    const p = pour(ROOTS[2]!, MOULDS.find((m) => m.id === 'place')!);
    expect(screen.getByTestId('mould-meaning')).toHaveTextContent(p.meaning);
    expect(screen.getByLabelText(`${p.word}, ${p.meaning}`)).toBeTruthy();
  });
});
