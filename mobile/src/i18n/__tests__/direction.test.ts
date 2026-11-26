import { act, renderHook } from '@testing-library/react-native';
import { I18nManager } from 'react-native';
import * as Updates from 'expo-updates';
import { useWelcome } from '../../state/welcome';
import { applyDirection, restartForDirection, useStartupDirection } from '../direction';
import { currentLanguage, useInterfaceLanguage } from '../store';

jest.mock('../generated/catalog', () => jest.requireActual('../../test-utils/catalogMock').catalogMock);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US' }] }));
jest.mock('expo-updates', () => ({ reloadAsync: jest.fn(() => Promise.resolve()) }));

const rtl = (value: boolean) => Object.defineProperty(I18nManager, 'isRTL', { value, configurable: true });

beforeEach(() => {
  jest.restoreAllMocks();
  jest.spyOn(I18nManager, 'allowRTL').mockImplementation(() => {});
  jest.spyOn(I18nManager, 'forceRTL').mockImplementation(() => {});
  useInterfaceLanguage.setState({ account: null, byLearner: {} });
  useWelcome.setState({ done: true });
});

it('flips an LTR app to RTL for Arabic and asks for a restart', () => {
  rtl(false);
  expect(applyDirection('ar')).toEqual({ needsRestart: true });
  expect(I18nManager.forceRTL).toHaveBeenCalledWith(true);
});

it('leaves an RTL app alone for Arabic', () => {
  rtl(true);
  expect(applyDirection('ar')).toEqual({ needsRestart: false });
  expect(I18nManager.forceRTL).not.toHaveBeenCalled();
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
});
