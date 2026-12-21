import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import ChildMenu from '../../app/child-menu';
import { ApiError } from '../../src/api/errors';
import { childSignOut } from '../../src/api/childSession';
import { copy } from '../../src/copy';
import { config } from '../../src/config';
import { useChildDevice } from '../../src/state/childDevice';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    canDismiss: jest.fn(() => false),
    dismiss: jest.fn(),
    dismissAll: jest.fn(),
  },
}));
jest.mock('../../src/api/queries', () => ({
  useMe: () => ({ data: { learners: [{ id: 'l2', displayName: 'Yusuf' }] } }),
  useActiveLearnerId: () => 'l2',
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../src/api/childSession', () => ({ childSignOut: jest.fn() }));

describe('Child menu Quran Lock link', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    config.quranLockEnabled = true;
  });
  afterAll(() => {
    config.quranLockEnabled = false;
  });

  it('opens Quran Lock on a child device', async () => {
    useChildDevice.setState({ learnerId: 'l2' });
    await render(<ChildMenu />);
    await fireEvent.press(screen.getByLabelText('Quran Lock'));
    expect(router.push).toHaveBeenCalledWith('/quran-lock');
  });

  // The menu is a sheet and Quran Lock is a full screen: pushed while the sheet is up, it opens
  // underneath it and the sheet stays on top, covering the set-up.
  it('closes itself before Quran Lock opens, so the menu is not left on top of it', async () => {
    (router.canDismiss as jest.Mock).mockReturnValue(true);
    useChildDevice.setState({ learnerId: 'l2' });
    await render(<ChildMenu />);
    await fireEvent.press(screen.getByLabelText('Quran Lock'));
    expect(router.dismiss).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/quran-lock');
    expect((router.dismiss as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
      (router.push as jest.Mock).mock.invocationCallOrder[0]!,
    );
    (router.canDismiss as jest.Mock).mockReturnValue(false);
  });

  it('is hidden on a child device while the feature flag is off', async () => {
    config.quranLockEnabled = false;
    useChildDevice.setState({ learnerId: 'l2' });
    await render(<ChildMenu />);
    expect(screen.queryByLabelText('Quran Lock')).toBeNull();
  });

  it('shows with only the child-lock flag on', async () => {
    config.quranLockEnabled = false;
    config.quranLockChildEnabled = true;
    useChildDevice.setState({ learnerId: 'l2' });
    await render(<ChildMenu />);
    config.quranLockChildEnabled = false;
    expect(screen.getByLabelText('Quran Lock')).toBeTruthy();
  });

  it('is not shown on a parent device', async () => {
    useChildDevice.setState({ learnerId: null });
    await render(<ChildMenu />);
    expect(screen.queryByLabelText('Quran Lock')).toBeNull();
  });
});

describe('Child menu sign-out', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useChildDevice.setState({ learnerId: 'l2' });
  });

  async function askToSignOut(pin = '246810') {
    await render(<ChildMenu />);
    await fireEvent.press(screen.getByLabelText('Sign out (parent only)'));
    await fireEvent.changeText(screen.getByLabelText('Parent PIN'), pin);
    await fireEvent.press(screen.getByLabelText('Sign out'));
  }

  it.each([
    ['wrong_pin', 401, copy.quranChildWrongPin],
    ['locked', 429, copy.quranChildPinLocked],
    ['rate_limited', 429, copy.quranChildPinLocked],
    ['parent_pin_required', 409, copy.quranLockPinNeeded],
  ])('says why in plain words when the server refuses the PIN (%s)', async (code, status, words) => {
    (childSignOut as jest.Mock).mockRejectedValue(new ApiError(status, code, 'raw server text'));
    await askToSignOut();
    expect((await screen.findByRole('alert')).props.children).toBe(words);
    expect(screen.queryByText('raw server text')).toBeNull();
  });

  it('never shows raw server text for an error it does not know', async () => {
    (childSignOut as jest.Mock).mockRejectedValue(new ApiError(500, 'boom', 'Internal Server Error xyz'));
    await askToSignOut();
    expect((await screen.findByRole('alert')).props.children).toBe(copy.quranLockGeneric);
  });

  it('tells a screen reader the Sign out button is off until the PIN is complete', async () => {
    await render(<ChildMenu />);
    await fireEvent.press(screen.getByLabelText('Sign out (parent only)'));
    expect(screen.getByLabelText('Sign out').props.accessibilityState).toEqual({ disabled: true });
    await fireEvent.changeText(screen.getByLabelText('Parent PIN'), '246810');
    expect(screen.getByLabelText('Sign out').props.accessibilityState).toEqual({ disabled: false });
  });

  it('has a Done button that closes the sheet', async () => {
    (router.canDismiss as jest.Mock).mockReturnValue(true);
    await render(<ChildMenu />);
    await fireEvent.press(screen.getByLabelText(copy.done));
    expect(router.dismiss).toHaveBeenCalledTimes(1);
    (router.canDismiss as jest.Mock).mockReturnValue(false);
  });

  it('Done goes to Today when the sheet cannot be dismissed', async () => {
    await render(<ChildMenu />);
    await fireEvent.press(screen.getByLabelText(copy.done));
    expect(router.replace).toHaveBeenCalledWith('/today');
  });
});
