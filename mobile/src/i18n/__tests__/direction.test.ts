import { act, renderHook } from '@testing-library/react-native';
import { Alert, I18nManager } from 'react-native';
import * as Updates from 'expo-updates';
import { useWelcome } from '../../state/welcome';
import { applyDirection, askToRestart, resetRestartPrompt, restartForDirection, useStartupDirection } from '../direction';
import { useLearner } from '../../state/learner';
import { currentLanguage, useInterfaceLanguage } from '../store';

jest.mock('../generated/catalog', () => jest.requireActual('../../test-utils/catalogMock').catalogMock);
let mockDevice = 'en-US';
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: mockDevice }] }));
jest.mock('expo-updates', () => ({ reloadAsync: jest.fn(() => Promise.resolve()) }));

const rtl = (value: boolean) => Object.defineProperty(I18nManager, 'isRTL', { value, configurable: true });

beforeEach(() => {
  mockDevice = 'en-US';
  jest.restoreAllMocks();
  jest.spyOn(I18nManager, 'allowRTL').mockImplementation(() => {});
  jest.spyOn(I18nManager, 'forceRTL').mockImplementation(() => {});
  useInterfaceLanguage.setState({ account: null, byLearner: {} });
  useWelcome.setState({ done: true });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  resetRestartPrompt();
});

it('flips an LTR app to RTL for Arabic and asks for a restart', () => {
  rtl(false);
  expect(applyDirection('ar')).toEqual({ needsRestart: true });
  expect(I18nManager.forceRTL).toHaveBeenCalledWith(true);
});

it('needs no restart for Arabic in an app already RTL', () => {
  rtl(true);
  expect(applyDirection('ar')).toEqual({ needsRestart: false });
  expect(I18nManager.forceRTL).toHaveBeenLastCalledWith(true);
});

it('flips an RTL app back to LTR for English', () => {
  rtl(true);
  expect(applyDirection('en')).toEqual({ needsRestart: true });
  expect(I18nManager.forceRTL).toHaveBeenCalledWith(false);
});

it('keeps the choice when the restart is declined, and applies it at the next launch', () => {
  rtl(false);
  useInterfaceLanguage.getState().setLanguage('ar', null);
  expect(applyDirection(currentLanguage()).needsRestart).toBe(true);
  // "Later": nothing reloads, the choice stays saved.
  expect(useInterfaceLanguage.getState().account).toBe('ar');
  // Next launch: forceRTL has taken effect.
  rtl(true);
  expect(applyDirection(currentLanguage())).toEqual({ needsRestart: false });
});

it('stops allowing RTL for an LTR language, so an RTL-locale Android phone leaves RTL', () => {
  // Android: isRTL = forced || (allowed && device language is RTL).
  rtl(true);
  expect(applyDirection('en')).toEqual({ needsRestart: true });
  expect(I18nManager.allowRTL).toHaveBeenLastCalledWith(false);
  expect(I18nManager.forceRTL).toHaveBeenLastCalledWith(false);
  rtl(false);
  expect(applyDirection('en')).toEqual({ needsRestart: false });
});

it('asks every time it is called, so a second explicit choice is not skipped', () => {
  rtl(false);
  askToRestart('ar');
  askToRestart('ar');
  expect(Alert.alert).toHaveBeenCalledTimes(2);
});

it('restarts the app to apply a new direction', async () => {
  await restartForDirection();
  expect(Updates.reloadAsync).toHaveBeenCalled();
});

describe('useStartupDirection', () => {
  it('waits for the saved choice to load, then applies its direction', async () => {
    rtl(false);
    useInterfaceLanguage.setState({ account: 'ar' });
    const { result } = await renderHook(() => useStartupDirection());
    await act(async () => {
      await useInterfaceLanguage.persist.rehydrate();
    });
    expect(result.current).toBe(true);
    expect(I18nManager.forceRTL).toHaveBeenCalledWith(true);
  });

  it('asks to restart when switching to a Learner whose language has the other direction', async () => {
    rtl(false);
    useInterfaceLanguage.setState({ account: 'en', byLearner: { L2: 'ar' } });
    useLearner.setState({ learnerId: 'L1' });
    await renderHook(() => useStartupDirection());
    expect(Alert.alert).not.toHaveBeenCalled();
    await act(async () => useLearner.setState({ learnerId: 'L2' }));
    expect(I18nManager.forceRTL).toHaveBeenLastCalledWith(true);
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });

  it('opens the app with defaults if saved state never finishes loading', async () => {
    jest.useFakeTimers();
    const spy = jest.spyOn(useInterfaceLanguage.persist, 'hasHydrated').mockReturnValue(false);
    const { result } = await renderHook(() => useStartupDirection());
    expect(result.current).toBe(false);
    await act(async () => jest.advanceTimersByTime(3000));
    expect(result.current).toBe(true);
    spy.mockRestore();
    jest.useRealTimers();
  });

  it('does not ask again on its own for a change the picker already asked about', async () => {
    rtl(false);
    useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
    await renderHook(() => useStartupDirection());
    await act(async () => {
      useInterfaceLanguage.getState().setLanguage('ar', null);
      askToRestart('ar');
    });
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });

  it('asks again when a declined direction is chosen a second time', async () => {
    rtl(false);
    useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
    await renderHook(() => useStartupDirection());
    await act(async () => useInterfaceLanguage.getState().setLanguage('ar', null));
    await act(async () => useInterfaceLanguage.getState().setLanguage('en', null));
    await act(async () => useInterfaceLanguage.getState().setLanguage('ar', null));
    expect(Alert.alert).toHaveBeenCalledTimes(2);
  });

  it('does not ask on a fresh install before a language is chosen; the picker asks on Continue', async () => {
    // An Arabic iPhone opens LTR until the app ships Arabic bundle localisations.
    mockDevice = 'ar-SA';
    rtl(false);
    useWelcome.setState({ done: false });
    await renderHook(() => useStartupDirection());
    expect(I18nManager.forceRTL).toHaveBeenLastCalledWith(true);
    expect(Alert.alert).not.toHaveBeenCalled();
  });
});

