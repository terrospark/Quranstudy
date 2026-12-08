import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { chromePalette } from '../chromePalette';
import { ReturnPill } from '../ReturnPill';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('ReturnPill', () => {
  it.each(['ios', 'android'] as const)('names the Recited ayah in the bar colours and returns to it (%s)', async (os) => {
    const restore = jest.replaceProperty(Platform, 'OS', os);
    const onPress = jest.fn();
    await render(<ReturnPill verseKey="2:5" direction="up" palette={chromePalette({ buttonFill: '#D7B56D', buttonInk: '#1A140E' })} bottom={100} onPress={onPress} />);
    const pill = screen.getByLabelText('Return to playing ayah 2:5');
    expect(screen.getByText('Return to 2:5')).toBeTruthy();
    fireEvent.press(pill);
    expect(onPress).toHaveBeenCalledTimes(1);
    restore.restore();
  });
});
