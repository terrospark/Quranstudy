import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Remove from '../../app/family/remove';

let mockName = 'Yusuf';
const mockApi = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true), dismiss: jest.fn() },
  useLocalSearchParams: () => ({ id: 'l2' }),
}));
jest.mock('../../src/api/client', () => ({
  ...jest.requireActual('../../src/api/client'),
  api: (...a: unknown[]) => mockApi(...a),
}));
jest.mock('../../src/api/supabase', () => ({}));
jest.mock('../../src/api/queries', () => ({
  ...jest.requireActual('../../src/api/queries'),
  useActiveLearnerId: () => 'l1',
  useMe: () => ({
    data: {
      learners: [
        { id: 'l1', kind: 'self', displayName: 'Aisha' },
        { id: 'l2', kind: 'child', displayName: mockName },
      ],
    },
    error: null,
  }),
}));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn(), warn: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const renderSheet = async () =>
  await render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <Remove />
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
const isOff = () => screen.getByRole('button', { name: /^Remove / }).props.accessibilityState.disabled;

beforeEach(() => {
  jest.clearAllMocks();
  mockName = 'Yusuf';
});

describe('typing the nickname to remove a profile', () => {
  it('matches whatever capitals the parent types', async () => {
    await renderSheet();
    const input = screen.getByLabelText('Type the nickname to confirm');
    expect(isOff()).toBe(true);
    await fireEvent.changeText(input, 'yusuf');
    expect(isOff()).toBe(false);
    await fireEvent.changeText(input, 'YUSUF  ');
    expect(isOff()).toBe(false);
  });

  it('still refuses a different name', async () => {
    await renderSheet();
    await fireEvent.changeText(screen.getByLabelText('Type the nickname to confirm'), 'Yusufa');
    expect(isOff()).toBe(true);
  });

  it('matches an Arabic nickname typed with the hamza as a separate mark', async () => {
    mockName = '\u0623\u0645\u064a\u0646'; // precomposed alef with hamza above
    await renderSheet();
    const typed = '\u0627\u0654\u0645\u064a\u0646'; // alef + combining hamza above
    expect(typed).not.toBe(mockName);
    await fireEvent.changeText(screen.getByLabelText('Type the nickname to confirm'), typed);
    expect(isOff()).toBe(false);
  });

  it('matches a Hausa nickname whatever the case of the hooked letters', async () => {
    mockName = '\u018aanjuma'; // capital D with hook
    await renderSheet();
    await fireEvent.changeText(screen.getByLabelText('Type the nickname to confirm'), '\u0257ANJUMA');
    expect(isOff()).toBe(false);
  });

  it('matches a nickname typed with a combined accent when it was saved with a separate one', async () => {
    mockName = 'Zoe\u0308'; // e + combining diaeresis
    await renderSheet();
    await fireEvent.changeText(screen.getByLabelText('Type the nickname to confirm'), 'zo\u00eb');
    expect(isOff()).toBe(false);
  });
});
