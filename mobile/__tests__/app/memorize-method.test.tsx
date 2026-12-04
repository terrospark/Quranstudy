import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MethodRoute from '../../app/memorize/method';
import { useActiveLearnerId, useChapters, useVerses } from '../../src/api/queries';
import type { Verse } from '../../src/api/types';
import { copy } from '../../src/copy';
import { useInterfaceLanguage } from '../../src/i18n/store';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useLocalSearchParams: jest.fn(),
}));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useVerses: jest.fn(),
}));
jest.mock('../../src/features/mvp', () => ({ inMvp: jest.fn(() => true) }));
// The session is Task 8's; here it only reports what it was opened with.
jest.mock('../../src/features/methods/MethodSession', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: T, Pressable } = require('react-native');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require('react');
  return {
    MethodSession: (p: {
      learnerId: string;
      method: string;
      chapter: number;
      verseKeys: string[];
      planPortion?: number;
      onClose: () => void;
    }) => {
      useEffect(() => {
        (globalThis as { sessionMounts?: number }).sessionMounts = ((globalThis as { sessionMounts?: number }).sessionMounts ?? 0) + 1;
      }, []);
      return (
        <Pressable accessibilityRole="button" accessibilityLabel="session close" onPress={p.onClose}>
          <T>{`session ${p.learnerId} ${p.method} ${p.chapter} ${p.verseKeys.join(',')} portion=${p.planPortion ?? 'none'}`}</T>
        </Pressable>
      );
    },
  };
});

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const verses = (chapter: number, n: number): Verse[] =>
  Array.from(
    { length: n },
    (_, i) =>
      ({
        id: chapter * 1000 + i + 1,
        verseKey: `${chapter}:${i + 1}`,
        verseNumber: i + 1,
      }) as unknown as Verse,
  );

const params = (p: Record<string, string | undefined>) => (useLocalSearchParams as jest.Mock).mockReturnValue(p);
const open = async () =>
  render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <MethodRoute />
    </SafeAreaProvider>,
  );
const press = async (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const sessionText = () => screen.getByText(/^session /).props.children as string;

beforeEach(() => {
  jest.clearAllMocks();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('../../src/features/mvp').inMvp as jest.Mock).mockReturnValue(true);
  (router.canGoBack as jest.Mock).mockReturnValue(true);
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue({
    data: [
      { id: 1, nameSimple: 'Al-Fatihah', versesCount: 7 },
      { id: 2, nameSimple: 'Al-Baqarah', versesCount: 286 },
      { id: 108, nameSimple: 'Al-Kawthar', versesCount: 3 },
    ],
  });
  (useVerses as jest.Mock).mockImplementation((c: number) => ({
    data: c === 2 ? verses(2, 286) : c === 108 ? verses(108, 3) : c === 1 ? verses(1, 7) : undefined,
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  }));
  params({ chapter: '2', from: '5' });
});

describe('method picker route', () => {
  it('shows three methods with their explanations', async () => {
    await open();
    for (const [name, about] of [
      [copy.methodThreeByThree, copy.methodThreeByThreeAbout],
      [copy.methodKuttab, copy.methodKuttabAbout],
      [copy.methodCounter, copy.methodCounterAbout],
    ]) {
      expect(screen.getByRole('button', { name: name })).toBeTruthy();
      expect(screen.getByText(about)).toBeTruthy();
    }
    expect(screen.getByRole('header', { name: copy.methodsTitle })).toBeTruthy();
  });

  it('choosing 3x3 at ayah 5 opens a session on 5-7', async () => {
    await open();
    await press(copy.methodThreeByThree);
    expect(sessionText()).toBe('session l1 threeByThree 2 2:5,2:6,2:7 portion=none');
  });

  it('takes five ayat for the Kuttab way and one for counting', async () => {
    await open();
    await press(copy.methodKuttab);
    expect(sessionText()).toContain('2:5,2:6,2:7,2:8,2:9 ');
  });

  it('near the surah end the portion is shorter', async () => {
    params({ chapter: '108', from: '2' });
    await open();
    await press(copy.methodKuttab);
    expect(sessionText()).toBe('session l1 kuttab 108 108:2,108:3 portion=none');
  });

  it('uses from..to when both are given, within the surah and the ten-ayah limit', async () => {
    params({ chapter: '1', from: '3', to: '40' });
    await open();
    await press(copy.methodKuttab);
    expect(sessionText()).toContain('1:3,1:4,1:5,1:6,1:7 ');
  });

  it('params open the session directly, with the plan portion', async () => {
    params({
      chapter: '2',
      from: '5',
      to: '7',
      method: 'threeByThree',
      portion: '2',
    });
    await open();
    expect(sessionText()).toBe('session l1 threeByThree 2 2:5,2:6,2:7 portion=2');
    expect(screen.queryByText(copy.methodThreeByThreeAbout)).toBeNull();
  });

  it('starts a fresh session when the portion changes', async () => {
    (globalThis as { sessionMounts?: number }).sessionMounts = 0;
    params({ chapter: '2', from: '5', to: '7', method: 'threeByThree' });
    const view = await open();
    expect((globalThis as { sessionMounts?: number }).sessionMounts).toBe(1);
    params({ chapter: '2', from: '8', to: '10', method: 'threeByThree' });
    await view.rerender(
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <MethodRoute />
      </SafeAreaProvider>,
    );
    expect(sessionText()).toContain('2:8,2:9,2:10 ');
    expect((globalThis as { sessionMounts?: number }).sessionMounts).toBe(2);
  });

  it('opens directly with only from, sliced to the method size', async () => {
    params({ chapter: '2', from: '5', method: 'counter' });
    await open();
    expect(sessionText()).toBe('session l1 counter 2 2:5 portion=none');
  });

  it('shows the picker for an unknown method and ignores a bad portion', async () => {
    params({ chapter: '2', from: '5', method: 'nope', portion: 'x' });
    await open();
    expect(screen.getByText(copy.methodKuttabAbout)).toBeTruthy();
    params({ chapter: '2', from: '5', method: 'kuttab', portion: '-1' });
    await open();
    expect(sessionText()).toContain('portion=none');
  });

  it('starts from the first ayah when from is missing or bad', async () => {
    params({ chapter: '2', from: 'abc' });
    await open();
    await press(copy.methodThreeByThree);
    expect(sessionText()).toContain('2:1,2:2,2:3 ');
  });

  it('goes back to Memorize for a missing or bad surah, or a start past the end', async () => {
    for (const p of [{ chapter: 'x' }, { chapter: '0' }, { chapter: '115', from: '1' }, { chapter: '1', from: '9' }]) {
      (router.replace as jest.Mock).mockClear();
      params(p);
      const view = await open();
      expect(router.replace).toHaveBeenCalledWith('/memorize');
      await view.unmount();
    }
  });

  it('without a surah in the link, offers a chooser and goes nowhere', async () => {
    params({});
    await open();
    expect(router.replace).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: `${copy.chooseSurah}, Al-Fatihah` })).toBeTruthy();
    expect(screen.getByText(copy.methodKuttabAbout)).toBeTruthy();
  });

  it('chooser: pick a surah and a first ayah, then a method, and the session gets those ayat', async () => {
    params({});
    await open();
    await press(`${copy.chooseSurah}, Al-Fatihah`);
    await press('Al-Baqarah');
    await press(`${copy.increaseAmount}, ${copy.hifzTestFrom}`);
    await press(`${copy.increaseAmount}, ${copy.hifzTestFrom}`);
    await press(copy.methodThreeByThree);
    expect(sessionText()).toBe('session l1 threeByThree 2 2:3,2:4,2:5 portion=none');
  });

  it('chooser: changing the surah starts again from its first ayah', async () => {
    params({});
    await open();
    await press(`${copy.chooseSurah}, Al-Fatihah`);
    await press('Al-Kawthar');
    await press(copy.methodKuttab);
    expect(sessionText()).toBe('session l1 kuttab 108 108:1,108:2,108:3 portion=none');
  });

  it('goes back to Memorize with no learner', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await open();
    expect(router.replace).toHaveBeenCalledWith('/memorize');
    expect(screen.queryByText(copy.methodsTitle)).toBeNull();
  });

  it('hidden when the flag is off', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('../../src/features/mvp').inMvp as jest.Mock).mockReturnValue(false);
    await open();
    expect(router.replace).toHaveBeenCalledWith('/memorize');
    expect(screen.queryByText(copy.methodsTitle)).toBeNull();
  });

  it('closes the picker, and the session, back out', async () => {
    await open();
    await press(copy.readerClose);
    expect(router.back).toHaveBeenCalled();
    params({ chapter: '2', from: '5', method: 'kuttab' });
    (router.back as jest.Mock).mockClear();
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await open();
    await press('session close');
    expect(router.replace).toHaveBeenCalledWith('/memorize');
  });

  it('shows a loading state while the surah loads', async () => {
    (useVerses as jest.Mock).mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      refetch: jest.fn(),
    });
    await open();
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('in Hausa shows no English method strings', async () => {
    useInterfaceLanguage.setState({ account: 'ha' });
    try {
      await open();
      expect(screen.getByRole('header', { name: copy.methodsTitle })).toBeTruthy();
      expect(screen.getByText(copy.methodKuttabAbout)).toBeTruthy();
      expect(screen.queryByText(/Learn new ayat|Three by three|Kuttab way|Count my repeats|each three times/)).toBeNull();
    } finally {
      useInterfaceLanguage.setState({ account: null });
    }
  });
});
