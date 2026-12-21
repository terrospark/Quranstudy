import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ChildJoin from '../../app/child-join';
import { ApiError } from '../../src/api/errors';
import { copy } from '../../src/copy';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
  canDismiss: jest.fn(() => false),
  dismissAll: jest.fn(),
};
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
}));
const mockJoinPairing = jest.fn();
const mockJoinPin = jest.fn();
jest.mock('../../src/api/childSession', () => ({
  joinWithPairing: (...a: unknown[]) => mockJoinPairing(...a),
  joinWithPin: (...a: unknown[]) => mockJoinPin(...a),
}));
jest.mock('../../src/api/supabase', () => ({}));
jest.mock('../../src/platform/NativeOnly', () => ({ NativeOnly: ({ children }: { children: unknown }) => children }));
let mockScan: ((e: { data: string }) => void) | undefined;
jest.mock('expo-camera', () => ({
  CameraView: ({ onBarcodeScanned }: { onBarcodeScanned: (e: { data: string }) => void }) => {
    mockScan = onBarcodeScanned;
    return null;
  },
  useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
}));

const GOOD = 'jariya://pair?t=' + 'a'.repeat(30);
const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const open = async () =>
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <ChildJoin />
    </SafeAreaProvider>,
  );
// The camera calls this once per frame: send the same code a lot of times in a row.
const frames = async (data: string, n = 30) => {
  for (let i = 0; i < n; i++) await act(async () => mockScan?.({ data }));
};

beforeEach(() => {
  jest.clearAllMocks();
  mockScan = undefined;
  mockRouter.canGoBack.mockReturnValue(true);
  mockJoinPairing.mockResolvedValue(undefined);
});

describe('Child sign-in by scanning', () => {
  it('sends a good code once however many frames the camera reports it in', async () => {
    await open();
    await frames(GOOD);
    expect(mockJoinPairing).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith('/today');
  });

  it('a code the server refuses is not sent again frame after frame', async () => {
    mockJoinPairing.mockRejectedValue(new ApiError(400, 'invalid_pairing', 'This code has expired.'));
    await open();
    await frames(GOOD);
    expect(mockJoinPairing).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('Scan again lets the child try the code once more, and only once per tap', async () => {
    mockJoinPairing.mockRejectedValue(new ApiError(400, 'invalid_pairing', 'This code has expired.'));
    await open();
    await frames(GOOD);
    await fireEvent.press(screen.getByLabelText(copy.quranChildScanAgain));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByLabelText(copy.quranChildScanAgain)).toBeNull();
    await frames(GOOD);
    expect(mockJoinPairing).toHaveBeenCalledTimes(2);
  });

  it('a code that is not from Jariya never reaches the server, and is reported once', async () => {
    await open();
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await frames('https://example.com/not-jariya');
    spy.mockRestore();
    expect(mockJoinPairing).not.toHaveBeenCalled();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    // Frames after the first change nothing, and a good code is not read until Scan again is tapped.
    await frames(GOOD, 3);
    expect(mockJoinPairing).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText(copy.quranChildScanAgain));
    await frames(GOOD, 3);
    expect(mockJoinPairing).toHaveBeenCalledTimes(1);
  });
});

describe('Child sign-in: Back', () => {
  it('goes back when there is a screen to go back to', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('goes to Today when there is nothing to go back to', async () => {
    mockRouter.canGoBack.mockReturnValue(false);
    await open();
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith('/today');
  });
});

describe('Child sign-in by typing', () => {
  const typed = async () => {
    await open();
    await fireEvent.press(screen.getByText(copy.childJoinUseName));
  };
  const fill = async (email: string, name: string, pin: string) => {
    await fireEvent.changeText(screen.getByLabelText(copy.childJoinEmailLabel), email);
    await fireEvent.changeText(screen.getByLabelText(copy.childJoinNameLabel), name);
    await fireEvent.changeText(screen.getByLabelText('PIN'), pin);
  };
  const off = () => screen.getByLabelText('Sign in').props.accessibilityState.disabled;

  it('asks for the parent’s email first, then the name, then the PIN', async () => {
    await typed();
    expect(screen.getByText(copy.childJoinTypeHint)).toBeTruthy();
    const labels = screen.getAllByLabelText(/./).map((n) => n.props.accessibilityLabel);
    const at = (l: string) => labels.indexOf(l);
    expect(at(copy.childJoinEmailLabel)).toBeGreaterThan(-1);
    expect(at(copy.childJoinEmailLabel)).toBeLessThan(at(copy.childJoinNameLabel));
    expect(at(copy.childJoinNameLabel)).toBeLessThan(at('PIN'));
    const email = screen.getByLabelText(copy.childJoinEmailLabel).props;
    expect(email.keyboardType).toBe('email-address');
    expect(email.autoCapitalize).toBe('none');
    expect(email.autoCorrect).toBe(false);
    expect(email.textContentType).toBe('emailAddress');
    const name = screen.getByLabelText(copy.childJoinNameLabel).props;
    expect(name.maxLength).toBe(30);
  });

  it('hands what was typed to joinWithPin untouched (it lower-cases the email and tidies the name: see childSession.test)', async () => {
    mockJoinPin.mockResolvedValue(undefined);
    await typed();
    await fill(' Mum@Example.com ', 'Yusuf   Ali', '482915');
    expect(screen.getByLabelText(copy.childJoinNameLabel).props.value).toBe('Yusuf   Ali');
    expect(off()).toBe(false);
    await fireEvent.press(screen.getByLabelText('Sign in'));
    expect(mockJoinPin).toHaveBeenCalledWith(' Mum@Example.com ', 'Yusuf   Ali', '482915');
    expect(mockRouter.replace).toHaveBeenCalledWith('/today');
  });

  it('keeps the button off without an email, a name or a full PIN', async () => {
    await typed();
    expect(off()).toBe(true);
    await fill('', 'Yusuf', '482915');
    expect(off()).toBe(true);
    await fill('mum@example', 'Yusuf', '482915');
    expect(off()).toBe(true);
    await fill('mum@example.com', '  ', '482915');
    expect(off()).toBe(true);
    await fill('mum@example.com', 'Yusuf', '48291');
    expect(off()).toBe(true);
    await fill('mum@example.com', 'Yusuf', '482915');
    expect(off()).toBe(false);
    expect(mockJoinPin).not.toHaveBeenCalled();
  });

  it('answers wrong_credentials with our own line, never the server text', async () => {
    mockJoinPin.mockRejectedValue(new ApiError(401, 'wrong_credentials', 'Server: no such child.'));
    await typed();
    await fill('mum@example.com', 'Yusuf', '482915');
    await fireEvent.press(screen.getByLabelText('Sign in'));
    expect(await screen.findByText(copy.childJoinWrong)).toBeTruthy();
    expect(screen.queryByText('Server: no such child.')).toBeNull();
  });

  it.each([
    ['the locked code', new ApiError(429, 'locked', 'Server: locked.')],
    ['a bare 429', new ApiError(429, undefined, 'Server: slow down.')],
  ])('answers %s with the 15 minute line, not the Parent PIN one', async (_n, err) => {
    mockJoinPin.mockRejectedValue(err);
    await typed();
    await fill('mum@example.com', 'Yusuf', '482915');
    await fireEvent.press(screen.getByLabelText('Sign in'));
    expect(await screen.findByText(copy.childJoinLocked)).toBeTruthy();
    expect(screen.queryByText(/Server:/)).toBeNull();
  });
});
