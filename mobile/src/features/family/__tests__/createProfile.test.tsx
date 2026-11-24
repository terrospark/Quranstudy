import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useWelcome } from '../../../state/welcome';
import { waitFor } from '../../../test-utils/waitFor';
import { CreateProfileForm } from '../CreateProfileForm';

const mockApi = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));
jest.mock('../../../api/client', () => ({
  ...jest.requireActual('../../../api/client'),
  api: (...a: unknown[]) => mockApi(...a),
}));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const ui = () => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <CreateProfileForm />
    </SafeAreaProvider>
  </QueryClientProvider>
);

beforeEach(() => {
  mockApi.mockReset().mockResolvedValue({});
  jest.mocked(router.replace).mockClear();
  jest.mocked(router.push).mockClear();
});

it('creates the account and the adult learner, then opens Today', async () => {
  useWelcome.setState({ audience: 'me', level: 'some' });
  await render(ui());
  await fireEvent.changeText(screen.getByLabelText('Your name'), '  Aisha ');
  await fireEvent.press(screen.getByTestId('create-profile-adult'));
  await fireEvent.press(screen.getByTestId('create-profile-save'));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/today'));
  expect(mockApi).toHaveBeenNthCalledWith(1, '/v1/me', {
    method: 'POST',
    body: { role: 'learner', adult_attested: true, display_name: 'Aisha' },
  });
  expect(mockApi).toHaveBeenNthCalledWith(2, '/v1/learners', {
    method: 'POST',
    body: { kind: 'self', nickname: 'Aisha', age_band: '18_plus', level: 'reads_slowly', goal: 'daily_reading' },
  });
});

it('caches the new profile before leaving, so the tabs do not send the user back to setup', async () => {
  useWelcome.setState({ audience: 'me', level: null });
  const qc = new QueryClient();
  mockApi.mockImplementation(async (path: string, init?: { method?: string }) =>
    path === '/v1/me' && !init
      ? { account: { id: 'a1', role: 'learner' }, learners: [{ id: 'l1', kind: 'self', nickname: 'Aisha' }] }
      : {},
  );
  await render(
    <QueryClientProvider client={qc}>
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <CreateProfileForm />
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
  await fireEvent.changeText(screen.getByLabelText('Your name'), 'Aisha');
  await fireEvent.press(screen.getByTestId('create-profile-adult'));
  await fireEvent.press(screen.getByTestId('create-profile-save'));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/today'));
  expect(qc.getQueryData<{ learners: unknown[] }>(['me'])?.learners).toHaveLength(1);
});

it('a parent setting up only for a child creates the account and goes to add the child', async () => {
  useWelcome.setState({ audience: 'child', level: null });
  await render(ui());
  await fireEvent.changeText(screen.getByLabelText('Your name'), 'Umm Yusuf');
  await fireEvent.press(screen.getByTestId('create-profile-adult'));
  await fireEvent.press(screen.getByTestId('create-profile-save'));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/family/add'));
  expect(mockApi.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
  expect(mockApi.mock.calls[0]![1].body.role).toBe('parent');
});

it('asks for a name and the 18+ confirmation before saving', async () => {
  useWelcome.setState({ audience: 'me', level: null });
  await render(ui());
  await fireEvent.press(screen.getByTestId('create-profile-save'));
  expect(screen.getByText(/enter your name/)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Your name'), 'Aisha');
  await fireEvent.press(screen.getByTestId('create-profile-save'));
  expect(screen.getByText(/18 or older\. Younger/)).toBeTruthy();
  expect(mockApi).not.toHaveBeenCalled();
});

it('shows the server error and stays on the form', async () => {
  useWelcome.setState({ audience: 'me', level: null });
  mockApi.mockRejectedValueOnce(new Error('Network down'));
  await render(ui());
  await fireEvent.changeText(screen.getByLabelText('Your name'), 'Aisha');
  await fireEvent.press(screen.getByTestId('create-profile-adult'));
  await fireEvent.press(screen.getByTestId('create-profile-save'));
  await waitFor(() => expect(screen.getByText('Network down')).toBeTruthy());
  expect(router.replace).not.toHaveBeenCalled();
});
