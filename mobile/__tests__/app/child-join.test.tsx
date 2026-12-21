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
