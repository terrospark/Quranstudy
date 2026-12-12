import { fireEvent, render, screen } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { MakhrajScreen } from '../MakhrajScreen';
import { placeOf } from '../makharij';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

describe('MakhrajScreen', () => {
  it('opens on qaf and moves to the place of the letter tapped', async () => {
    await render(<MakhrajScreen />);
    expect(screen.getByTestId('makhraj-place')).toHaveTextContent(placeOf('ق')!.name);
    await fireEvent.press(screen.getByTestId('makhraj-letter-ب'));
    expect(screen.getByTestId('makhraj-place')).toHaveTextContent(placeOf('ب')!.name);
    expect(screen.getByLabelText(copy.makhrajMapLabel('ب', placeOf('ب')!.name))).toBeTruthy();
    expect(screen.getByTestId('makhraj-letter-ب').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
  });
});
