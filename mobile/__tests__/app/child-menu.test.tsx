import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import ChildMenu from '../../app/child-menu';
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
