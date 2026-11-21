import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useOnboardingStore } from '../onboardingStore';
import { MiniMushafPage } from '../MiniMushafPage';
import { OnboardingNative } from '../OnboardingNative';
import { usePlayer } from '../../../audio/player';

jest.mock('expo-router', () => ({
  router: {
    replace: jest.fn(),
    push: jest.fn(),
    back: jest.fn(),
  },
}));

jest.mock('../../../haptics', () => ({
  haptics: {
    select: jest.fn(),
    tick: jest.fn(),
    warn: jest.fn(),
    success: jest.fn(),
  },
}));

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(async () => {
  jest.clearAllMocks();
  await act(async () => {
    useOnboardingStore.getState().resetForTests();
  });
});

afterEach(async () => {
  await act(async () => {
    cleanup();
  });
});

describe('OnboardingNative 3-Step Flow', () => {
  it('runs through step 1 (goal), step 2 (reciter with 5s preview), step 3 (theme & start)', async () => {
    const playWordSpy = jest.spyOn(usePlayer.getState(), 'playWord').mockResolvedValue();

    const { getByText, getAllByText, getByRole, getByTestId } = await render(<OnboardingNative />);

    // --- Step 1: Goal ---
    expect(getByText('Set Your Daily Goal')).toBeTruthy();
    expect(getAllByText('4').length).toBeGreaterThan(0);
    expect(getByText('pages / day')).toBeTruthy();

    // Increase goal
    await fireEvent.press(getByRole('button', { name: 'Increase goal' }));
    expect(useOnboardingStore.getState().goalTarget).toBe(5);

    // Switch to minutes
    await fireEvent.press(getByRole('button', { name: 'Count by minutes' }));
    expect(useOnboardingStore.getState().goalType).toBe('minutes');

    // Advance to Step 2
    await fireEvent.press(getByRole('button', { name: 'Continue to Reciter' }));
    expect(useOnboardingStore.getState().step).toBe(2);

    // --- Step 2: Reciter ---
    expect(getByText('Choose Your Reciter')).toBeTruthy();
    expect(getByText('Mishari Rashid Alafasy')).toBeTruthy();
    expect(getByText('AbdulBaset AbdulSamad')).toBeTruthy();

    // Test 5s preview
    await fireEvent.press(getByRole('button', { name: 'Preview Mishari Rashid Alafasy for 5 seconds' }));
    expect(playWordSpy).toHaveBeenCalled();
    expect(getByText('Playing 5s...')).toBeTruthy();

    // Select Abdul Basit
    await fireEvent.press(getByRole('radio', { name: 'AbdulBaset AbdulSamad' }));
    expect(useOnboardingStore.getState().reciterId).toBe(2);

    // Advance to Step 3
    await fireEvent.press(getByRole('button', { name: 'Continue to Atmosphere' }));
    expect(useOnboardingStore.getState().step).toBe(3);

    // --- Step 3: Atmosphere / Theme Preview ---
    expect(getByText('Choose Atmosphere')).toBeTruthy();
    expect(getByTestId('mini-mushaf-page')).toBeTruthy();
    expect(getByText('Madinah Night')).toBeTruthy();
    expect(getByText('Limestone')).toBeTruthy();

    // Select Limestone
    await fireEvent.press(getByRole('button', { name: 'Select Limestone theme' }));
    expect(useOnboardingStore.getState().theme).toBe('limestone');

    // Finish onboarding
    await act(async () => {
      fireEvent.press(getByRole('button', { name: 'Begin Reading Page 1' }));
    });

    expect(useOnboardingStore.getState().completed).toBe(true);
    expect(router.replace).toHaveBeenCalledWith('/reader/1?page=1');
  });
});

describe('Onboarding Store', () => {
  it('initializes with step 1 and default values', () => {
    const s = useOnboardingStore.getState();
    expect(s.step).toBe(1);
    expect(s.goalType).toBe('pages');
    expect(s.goalTarget).toBe(4);
    expect(s.theme).toBe('madinahNight');
    expect(s.reciterId).toBe(7);
  });

  it('updates goal, reciter, theme, and completes onboarding', async () => {
    const s = useOnboardingStore.getState();
    s.setGoal('minutes', 20);
    s.setReciter(2);
    s.setTheme('limestone');

    const updated = useOnboardingStore.getState();
    expect(updated.goalType).toBe('minutes');
    expect(updated.goalTarget).toBe(20);
    expect(updated.reciterId).toBe(2);
    expect(updated.theme).toBe('limestone');

    await updated.completeOnboarding();
    expect(useOnboardingStore.getState().completed).toBe(true);
  });
});

describe('MiniMushafPage', () => {
  it('renders authentic Al-Fatihah page layout in Madinah Night', async () => {
    await render(<MiniMushafPage theme="madinahNight" />);
    expect(screen.getByTestId('mini-mushaf-page')).toBeTruthy();
    expect(screen.getByText('الجزء ١')).toBeTruthy();
    expect(screen.getAllByText('سُورَةُ الفَاتِحَةِ').length).toBeGreaterThan(0);
    expect(screen.getByText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ﴿١﴾')).toBeTruthy();
    expect(screen.getByText('١')).toBeTruthy();
  });

  it('renders in Limestone and Night themes', async () => {
    const { unmount } = await render(<MiniMushafPage theme="limestone" />);
    expect(screen.getByTestId('mini-mushaf-page')).toBeTruthy();
    unmount();

    await render(<MiniMushafPage theme="night" />);
    expect(screen.getByTestId('mini-mushaf-page')).toBeTruthy();
  });
});
