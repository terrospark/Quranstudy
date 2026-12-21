import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';
import { copy } from '../../../copy';
import { MAX_FONT_SCALE } from '../../../theme/type';
import { ShareSheet } from '../ShareSheet';

const mockAvailable = jest.fn(async () => true);
jest.mock('expo-sharing', () => ({ isAvailableAsync: () => mockAvailable(), shareAsync: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const flush = () => act(async () => undefined);
const setup = async (over: Partial<React.ComponentProps<typeof ShareSheet>> = {}) => {
  const props = { visible: true, onClose: jest.fn(), onCopy: jest.fn(async () => true), onImage: jest.fn(), imageFailed: false, ...over };
  return { props, view: await render(<ShareSheet {...props} />) };
};

beforeEach(() => {
  mockAvailable.mockResolvedValue(true);
  Platform.OS = 'ios';
});

describe('the share sheet', () => {
  it('offers Copy text and Share as image, with 44-point rows and the text scale capped', async () => {
    await setup();
    await flush();
    for (const id of ['adhkar-share-copy', 'adhkar-share-image']) {
      expect(StyleSheet.flatten(screen.getByTestId(id).props.style).minHeight).toBeGreaterThanOrEqual(44);
    }
    expect(screen.getByRole('button', { name: copy.adhkar.shareCopyText })).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.adhkar.shareAsImage })).toBeTruthy();
    for (const t of screen.getAllByText(/.+/)) expect(t.props.maxFontSizeMultiplier).toBe(MAX_FONT_SCALE);
  });

  it('copies, then says "Copied" on the row itself', async () => {
    const { props } = await setup();
    await fireEvent.press(screen.getByTestId('adhkar-share-copy'));
    await flush();
    expect(props.onCopy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: copy.adhkar.shareCopied })).toBeTruthy();
  });

  it('does not say "Copied" when the phone would not copy', async () => {
    await setup({ onCopy: jest.fn(async () => false) });
    await fireEvent.press(screen.getByTestId('adhkar-share-copy'));
    await flush();
    expect(screen.queryByRole('button', { name: copy.adhkar.shareCopied })).toBeNull();
  });

  it('asks for the picture when Share as image is pressed', async () => {
    const { props } = await setup();
    await flush();
    await fireEvent.press(screen.getByTestId('adhkar-share-image'));
    expect(props.onImage).toHaveBeenCalledTimes(1);
  });

  it('leaves out Share as image on the web, and where the phone cannot share a picture', async () => {
    Platform.OS = 'web';
    const web = await setup();
    await flush();
    expect(screen.queryByTestId('adhkar-share-image')).toBeNull();
    expect(screen.getByTestId('adhkar-share-copy')).toBeTruthy();
    await web.view.unmount();
    Platform.OS = 'ios';
    mockAvailable.mockResolvedValue(false);
    await setup();
    await flush();
    expect(screen.queryByTestId('adhkar-share-image')).toBeNull();
  });

  it('says so when the picture could not be shared', async () => {
    await setup({ imageFailed: true });
    expect(screen.getByTestId('adhkar-share-failed')).toHaveTextContent(copy.adhkar.shareImageFailed);
  });

  it('draws nothing when closed, and closes from the scrim', async () => {
    const closed = await setup({ visible: false });
    expect(screen.queryByTestId('adhkar-share-sheet')).toBeNull();
    await closed.view.unmount();
    const { props } = await setup();
    await fireEvent.press(screen.getByTestId('adhkar-share-scrim'));
    expect(props.onClose).toHaveBeenCalled();
  });
});
