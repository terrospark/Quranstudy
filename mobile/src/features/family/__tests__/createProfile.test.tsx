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
  useWelcome.setState({ audience: null, level: null, preset: null });
  mockApi.mockReset().mockResolvedValue({});
  jest.mocked(router.replace).mockClear();
  jest.mocked(router.push).mockClear();
});

async function nameStep(name: string) {
  await fireEvent.changeText(screen.getByLabelText('Your name'), name);
  await fireEvent.press(screen.getByTestId('create-profile-next'));
}

async function begin() {
  await fireEvent.press(screen.getByTestId('create-profile-adult'));
  await fireEvent.press(screen.getByTestId('create-profile-save'));
}

it('walks name and preview only, then creates the account and learner and opens Today', async () => {
  useWelcome.setState({ audience: 'me', level: 'some', preset: 'read' });
  await render(ui());
  await nameStep('  Aisha Bint Ali ');
  // There is no goal question: the preview is the second and last screen.
  expect(screen.queryByText(/What brings you to the Quran/)).toBeNull();
  expect(screen.queryByTestId('create-profile-goal-memorize')).toBeNull();
  expect(screen.getByText('AA')).toBeTruthy();
  expect(screen.getByText('Reading slowly · Daily reading')).toBeTruthy();
  await begin();
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/today'));
  expect(mockApi).toHaveBeenNthCalledWith(1, '/v1/me', {
    method: 'POST',
    body: { role: 'learner', adult_attested: true, display_name: 'Aisha Bint Ali' },
  });
  expect(mockApi).toHaveBeenNthCalledWith(2, '/v1/learners', {
    method: 'POST',
    body: { kind: 'self', nickname: 'Aisha Bint Ali', age_band: '18_plus', level: 'reads_slowly', goal: 'daily_reading' },
  });
  expect(router.push).not.toHaveBeenCalled();
});

it('posts the goal derived from the welcome: memorize preset gives memorize', async () => {
  useWelcome.setState({ audience: 'me', level: 'fluent', preset: 'memorize' });
  await render(ui());
  await nameStep('Aisha');
  expect(screen.getByText('Reading fluently · Memorize')).toBeTruthy();
  await begin();
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/today'));
  expect(mockApi.mock.calls[1]![1].body).toMatchObject({ level: 'reads_fluently', goal: 'memorize' });
});

it('a beginner is set to learn to read, whatever the day preset', async () => {
  useWelcome.setState({ audience: 'me', level: 'beginner', preset: 'memorize' });
  await render(ui());
  await nameStep('Aisha');
  await begin();
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/today'));
  expect(mockApi.mock.calls[1]![1].body).toMatchObject({ level: 'learning_letters', goal: 'learn_to_read' });
});

it('cannot move on without a name, and Back returns to the previous step', async () => {
  useWelcome.setState({ audience: 'me', level: null, preset: null });
  await render(ui());
  expect(screen.getByTestId('create-profile-next')).toBeDisabled();
  await nameStep('Aisha');
  await fireEvent.press(screen.getByTestId('create-profile-back'));
  expect(screen.getByLabelText('Your name')).toBeTruthy();
});

it('caches the new profile before leaving, so the tabs do not send the user back to setup', async () => {
  useWelcome.setState({ audience: 'me', level: null, preset: null });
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
  await nameStep('Aisha');
  await begin();
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/today'));
  expect(qc.getQueryData<{ learners: unknown[] }>(['me'])?.learners).toHaveLength(1);
  // The day from the welcome is saved on Today, so no Daily Portion sheet opens here.
  expect(router.push).not.toHaveBeenCalled();
});

it('a parent setting up only for a child goes to add the child', async () => {
  useWelcome.setState({ audience: 'child', level: null });
  await render(ui());
  await nameStep('Umm Yusuf');
  expect(screen.getByText('Your parent account')).toBeTruthy();
  await begin();
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/family/add'));
  expect(mockApi.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
  expect(mockApi.mock.calls[0]![1].body.role).toBe('parent');
});

it('asks for the 18+ confirmation before saving', async () => {
  useWelcome.setState({ audience: 'child', level: null });
  await render(ui());
  await nameStep('Aisha');
  await fireEvent.press(screen.getByTestId('create-profile-save'));
  expect(screen.getByText(/18 or older\. A child joins/)).toBeTruthy();
  expect(mockApi).not.toHaveBeenCalled();
});

it('shows the server error and stays on the form', async () => {
  useWelcome.setState({ audience: 'child', level: null });
  mockApi.mockRejectedValueOnce(new Error('Network down'));
  await render(ui());
  await nameStep('Aisha');
  await begin();
  await waitFor(() => expect(screen.getByText('Network down')).toBeTruthy());
  expect(router.replace).not.toHaveBeenCalled();
});
