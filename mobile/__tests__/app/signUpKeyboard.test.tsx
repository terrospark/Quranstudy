import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DeviceEventEmitter, Platform, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ChildJoin from '../../app/child-join';
import SignIn from '../../app/sign-in';
import { CreateProfileForm } from '../../src/features/family/CreateProfileForm';
import { LargeTitle } from '../../src/ui/LargeTitle';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../src/api/childSession', () => ({ joinWithPairing: jest.fn(), joinWithPin: jest.fn() }));
jest.mock('../../src/platform/NativeOnly', () => ({ NativeOnly: ({ children }: { children: unknown }) => children }));
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
}));
jest.mock('../../src/api/supabase', () => ({ supabase: { auth: {} } }));

const SCREEN = { x: 0, y: 0, width: 360, height: 800 };
const METRICS = { frame: SCREEN, insets: { top: 24, left: 0, right: 0, bottom: 24 } };

afterEach(() => jest.restoreAllMocks());

/** Android 16 draws the app behind the keyboard, so the screen has to make the room itself. */
it.each([
  ['the sign-up screen', 'sign-in', <SignIn key="s" />],
  ['the name step', 'create-profile-root', <CreateProfileForm key="p" />],
  ['a child’s sign-in', 'child-join', <ChildJoin key="c" />],
  ['every page with a large title', 'large-title', <LargeTitle key="l" title="Account" />],
])('%s makes room for the keyboard on Android, and gives it back', async (_name, id, ui) => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await render(
    <QueryClientProvider client={new QueryClient()}>
      <SafeAreaProvider initialMetrics={METRICS}>{ui}</SafeAreaProvider>
    </QueryClientProvider>,
  );
  const room = () => StyleSheet.flatten(screen.getByTestId(id).props.style).paddingBottom ?? 0;
  await fireEvent(screen.getByTestId(id), 'layout', { persist: () => {}, nativeEvent: { layout: SCREEN } });
  expect(room()).toBe(0);

  await act(async () => {
    DeviceEventEmitter.emit('keyboardDidShow', {
      duration: 0,
      easing: 'keyboard',
      endCoordinates: { screenX: 0, screenY: 500, width: 360, height: 276 },
    });
  });
  expect(room()).toBe(300);

  await act(async () => {
    DeviceEventEmitter.emit('keyboardDidHide', null);
  });
  expect(room()).toBe(0);
});
