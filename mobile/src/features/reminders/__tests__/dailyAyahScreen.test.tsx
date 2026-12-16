import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { copy } from '../../../copy';
import { DailyAyahScreen } from '../daily/DailyAyahScreen';
import { dailyText } from '../dailyText';
import { daysText, dailySummary } from '../daily/summary';
import * as ayahOfDay from '../ayahOfDay';
import { AYAH_OF_DAY_DEFAULTS, useAyahOfDay } from '../ayahOfDay';
import { useUserHighlights } from '../../reader/userHighlights';
import * as permission from '../../../notifications/permission';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockVerse = {
  id: 1, verseKey: '112:1', verseNumber: 1, textUthmani: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ', pageNumber: 604, juzNumber: 30, words: [],
  translations: [{ id: 20, resourceId: 20, text: 'Say, He is Allah, the One.' }],
};
jest.mock('../../../api/queries', () => ({
  useVerses: () => ({ data: [mockVerse], isLoading: false }),
  useChapters: () => ({ data: [{ id: 112, nameSimple: 'Al-Ikhlas' }] }),
}));

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const show = () => render(<SafeAreaProvider initialMetrics={{ frame, insets }}><DailyAyahScreen /></SafeAreaProvider>);

beforeEach(() => {
  useAyahOfDay.setState({ ...AYAH_OF_DAY_DEFAULTS, enabled: true });
  useUserHighlights.setState({ ayahs: [] });
});
afterEach(() => jest.restoreAllMocks());

describe('Ayah of the day screen', () => {
  it('is off until switched on, and stays off when notifications are refused', async () => {
    useAyahOfDay.setState({ enabled: false });
    const ask = jest.spyOn(permission, 'ensureNotificationPermission').mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await show();
    const toggle = () => screen.getByTestId('ayah-of-day-switch');
    expect(toggle().props.value).toBe(false);
    await fireEvent(toggle(), 'valueChange', true);
    await waitFor(() => expect(ask).toHaveBeenCalledWith({ ask: true }));
    expect(useAyahOfDay.getState().enabled).toBe(false);
    await fireEvent(toggle(), 'valueChange', true);
    await waitFor(() => expect(useAyahOfDay.getState().enabled).toBe(true));
  });

  it('shows a preview of the notification, and the Arabic only when asked for', async () => {
    await show();
    expect(screen.getByTestId('daily-ayah-preview')).toBeTruthy();
    expect(screen.getByText('Say, He is Allah, the One.')).toBeTruthy();
    expect(screen.queryByTestId('daily-ayah-preview-arabic')).toBeNull();
    await act(async () => useAyahOfDay.setState({ show: 'both' }));
    expect(screen.getByTestId('daily-ayah-preview-arabic').props.children).toBe(mockVerse.textUthmani);
  });

  it("Ayah: today's reflection is a fourth source, previewed as its translation only", async () => {
    useAyahOfDay.setState({ show: 'both' });
    await show();
    expect(screen.getByTestId('daily-ayah-preview-arabic')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('daily-ayah-tab-ayah'));
    await fireEvent.press(screen.getByTestId('ayah-of-day-source-reflection'));
    expect(useAyahOfDay.getState().source).toBe('reflection');
    expect(screen.getByText(copy.ayahOfDaySourceReflection)).toBeTruthy();
    expect(screen.getByText(dailyText.sourceReflectionHint)).toBeTruthy();
    expect(screen.queryByTestId('daily-ayah-preview-arabic')).toBeNull();
    expect(screen.getByText(dailyText.noteText)).toBeTruthy();
    // The choice of Arabic is kept for the other sources.
    expect(useAyahOfDay.getState().show).toBe('both');
  });

  it('sends a test notification and says what happened', async () => {
    const send = jest.spyOn(ayahOfDay, 'sendAyahOfDayTest').mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await show();
    await fireEvent.press(screen.getByTestId('daily-ayah-test'));
    await waitFor(() => expect(screen.getByText(dailyText.testSent)).toBeTruthy());
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ body: expect.stringContaining('Say, He is Allah') }));
    await fireEvent.press(screen.getByTestId('daily-ayah-test'));
    await waitFor(() => expect(screen.getByText(dailyText.testRefused)).toBeTruthy());
  });

  it('has four tabs, When first', async () => {
    await show();
    expect(screen.getAllByRole('tab')).toHaveLength(4);
    expect(screen.getByTestId('daily-ayah-tab-when').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('daily-ayah-when')).toBeTruthy();
  });

  it('When: the prayer, the delay, the days', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('ayah-of-day-prayer-Maghrib'));
    await fireEvent.press(screen.getByTestId('ayah-of-day-after-30'));
    await fireEvent.press(screen.getByTestId('ayah-of-day-day-5'));
    expect(useAyahOfDay.getState()).toMatchObject({ prayer: 'Maghrib', after: 30 });
    expect(useAyahOfDay.getState().days[5]).toBe(false);
  });

  it('When: a set time, moved a quarter hour at a time, keeping the prayer choice', async () => {
    await show();
    expect(screen.queryByTestId('ayah-of-day-time')).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: dailyText.atTime }));
    expect(useAyahOfDay.getState().when).toBe('time');
    expect(screen.queryByTestId('ayah-of-day-prayer-Fajr')).toBeNull();
    expect(screen.getByTestId('ayah-of-day-time').props.children).toBe('07:00');
    await fireEvent.press(screen.getByTestId('ayah-of-day-time-later'));
    expect(useAyahOfDay.getState().time).toBe('07:15');
    await fireEvent.press(screen.getByTestId('ayah-of-day-time-earlier'));
    await fireEvent.press(screen.getByTestId('ayah-of-day-time-earlier'));
    expect(useAyahOfDay.getState().time).toBe('06:45');
    await fireEvent.press(screen.getByRole('radio', { name: copy.ayahOfDayWhenPrayer }));
    expect(screen.getByTestId('ayah-of-day-prayer-Fajr')).toBeTruthy();
  });

  it('Ayah: three sources, a note when nothing is saved, short ayahs and no repeats', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('daily-ayah-tab-ayah'));
    expect(screen.getByTestId('ayah-of-day-source-reading').props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByTestId('ayah-of-day-source-saved'));
    expect(useAyahOfDay.getState().source).toBe('saved');
    expect(screen.getByText(copy.ayahOfDaySourceSavedEmpty)).toBeTruthy();
    await act(async () => useUserHighlights.setState({ ayahs: ['2:255'] }));
    expect(screen.queryByTestId('ayah-of-day-source-empty')).toBeNull();
    await fireEvent(screen.getByTestId('ayah-of-day-short'), 'valueChange', false);
    await fireEvent(screen.getByTestId('ayah-of-day-norepeat'), 'valueChange', false);
    expect(useAyahOfDay.getState()).toMatchObject({ shortOnly: false, noRepeat: false });
  });

  it('Show: Arabic / meaning / both, the reference, and lock-screen privacy', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('daily-ayah-tab-show'));
    await fireEvent.press(screen.getByTestId('ayah-of-day-show-arabic'));
    expect(useAyahOfDay.getState().show).toBe('arabic');
    expect(screen.getByTestId('ayah-of-day-ref')).toBeTruthy();
    await fireEvent(screen.getByTestId('ayah-of-day-hide'), 'valueChange', true);
    expect(useAyahOfDay.getState().hideOnLock).toBe(true);
    expect(screen.queryByTestId('ayah-of-day-ref')).toBeNull();
    expect(screen.getByText(dailyText.noteHidden)).toBeTruthy();
  });

  it('Sound: soft or silent, and what tapping opens', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('daily-ayah-tab-sound'));
    await fireEvent.press(screen.getByRole('radio', { name: dailyText.soundSilent }));
    expect(useAyahOfDay.getState().sound).toBe('silent');
    await fireEvent.press(screen.getByTestId('ayah-of-day-opens-tafsir'));
    expect(useAyahOfDay.getState().opens).toBe('tafsir');
  });
});

describe('summary', () => {
  it('words the days', () => {
    expect(daysText([true, true, true, true, true, true, true])).toBe(dailyText.everyDay);
    expect(daysText([false, true, true, true, true, true, false])).toBe(dailyText.weekdays);
    expect(daysText([false, false, false, false, false, true, false])).toBe(dailyText.fridays);
    expect(daysText([false, false, false, false, false, false, false])).toBe(dailyText.noDays);
  });

  it('says off, no days, or when', () => {
    const o = { ...AYAH_OF_DAY_DEFAULTS };
    expect(dailySummary(false, o)).toBe(dailyText.off);
    expect(dailySummary(true, { ...o, days: o.days.map(() => false) })).toBe(copy.ayahOfDayNoDays);
    expect(dailySummary(true, { ...o, when: 'time', time: '06:30' })).toContain('06:30');
  });
});
