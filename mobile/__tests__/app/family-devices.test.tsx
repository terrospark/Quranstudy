import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ChildDevices from '../../app/family/devices';
import { ApiError } from '../../src/api/errors';
import { copy } from '../../src/copy';
import { waitFor } from '../../src/test-utils/waitFor';

const mockApi = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({ id: 'l2' }),
}));
jest.mock('../../src/api/client', () => ({
  ...jest.requireActual('../../src/api/client'),
  api: (...a: unknown[]) => mockApi(...a),
}));
jest.mock('../../src/api/supabase', () => ({}));
jest.mock('../../src/api/queries', () => ({
  useMe: () => ({ data: { email: 'mum@example.com', learners: [{ id: 'l2', kind: 'child', displayName: 'Yusuf' }] }, error: null }),
}));
jest.mock('../../src/features/family/QrCode', () => ({ QrCode: () => null }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let qc: QueryClient;
let pinSet: boolean;
const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const renderScreen = async () =>
  await render(
    <QueryClientProvider client={qc}>
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <ChildDevices />
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
async function find<T>(q: () => T): Promise<T> {
  let r!: T;
  await waitFor(() => {
    r = q();
  });
  return r;
}
const puts = (path: string) => mockApi.mock.calls.filter((c) => c[0] === path && c[1]?.method === 'PUT');
const disabled = (label: string) => screen.getByLabelText(label).props.accessibilityState.disabled;

beforeEach(() => {
  jest.clearAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  pinSet = false;
  mockApi.mockImplementation(async (path: string, init?: { method?: string }) => {
    if (path === '/v1/me/parent-pin') {
      if (init?.method === 'PUT') pinSet = true;
      return { set: pinSet };
    }
    if (path === '/v1/learners/l2/login') return { username: init?.method === 'PUT' ? 'star_1' : null };
    if (path === '/v1/learners/l2/devices') return { devices: [] };
    return {};
  });
});
afterEach(() => qc.clear());

describe("Choosing a Parent PIN on the parent's phone", () => {
  it('says which PINs are refused before anything is typed, for the parent PIN and the child PIN', async () => {
    await renderScreen();
    await find(() => screen.getByLabelText("Child PIN"));
    await find(() => screen.getByLabelText('Parent PIN'));
    expect(screen.getAllByText(copy.parentPinHint)).toHaveLength(2);
  });

  it.each(['123456', '111111', '121212'])('refuses %s on the spot, in plain words, and sends nothing', async (pin) => {
    await renderScreen();
    await fireEvent.changeText(await find(() => screen.getByLabelText('Parent PIN')), pin);
    expect(await find(() => screen.getByText(copy.parentPinGuessable))).toBeTruthy();
    expect(disabled('Save Parent PIN')).toBe(true);
    await fireEvent.press(screen.getByLabelText('Save Parent PIN'));
    expect(puts('/v1/me/parent-pin')).toHaveLength(0);
  });

  it('saves a PIN that is not easy to guess', async () => {
    await renderScreen();
    await fireEvent.changeText(await find(() => screen.getByLabelText('Parent PIN')), '905318');
    await fireEvent.changeText(screen.getByLabelText(copy.parentPinAgainLabel), '905318');
    expect(screen.queryByText(copy.parentPinGuessable)).toBeNull();
    await fireEvent.press(screen.getByLabelText('Save Parent PIN'));
    await waitFor(() => expect(puts('/v1/me/parent-pin')).toHaveLength(1));
    expect(puts('/v1/me/parent-pin')[0][1].body).toEqual({ pin: '905318' });
    expect(await find(() => screen.getByLabelText('Change Parent PIN'))).toBeTruthy();
  });
});

describe("Choosing the child's sign-in name on the parent's phone", () => {
  const nameField = () => screen.getByLabelText(copy.childLoginNameLabel);

  it('takes free typing: capitals, spaces and Arabic letters stay as typed, up to 30 characters', async () => {
    await renderScreen();
    await fireEvent.changeText(await find(() => nameField()), 'Yusuf Ali');
    expect(nameField().props.value).toBe('Yusuf Ali');
    await fireEvent.changeText(nameField(), 'يوسف علي');
    expect(nameField().props.value).toBe('يوسف علي');
    expect(nameField().props.maxLength).toBe(30);
    expect(nameField().props.autoCapitalize).toBe('words');
    expect(nameField().props.autoCorrect).toBe(false);
  });

  it('saves "Yusuf Ali" with its spaces tidied', async () => {
    await renderScreen();
    await fireEvent.changeText(await find(() => nameField()), '  Yusuf   Ali ');
    await fireEvent.changeText(screen.getByLabelText('Child PIN'), '482915');
    expect(disabled('Save sign-in')).toBe(false);
    await fireEvent.press(screen.getByLabelText('Save sign-in'));
    await waitFor(() => expect(puts('/v1/learners/l2/login')).toHaveLength(1));
    expect(puts('/v1/learners/l2/login')[0][1].body).toEqual({ username: 'Yusuf Ali', pin: '482915' });
  });

  it('saves an Arabic-script name', async () => {
    await renderScreen();
    await fireEvent.changeText(await find(() => nameField()), 'يوسف');
    await fireEvent.changeText(screen.getByLabelText('Child PIN'), '482915');
    await fireEvent.press(screen.getByLabelText('Save sign-in'));
    await waitFor(() => expect(puts('/v1/learners/l2/login')).toHaveLength(1));
    expect(puts('/v1/learners/l2/login')[0][1].body).toEqual({ username: 'يوسف', pin: '482915' });
  });

  it('keeps Save off for a blank name and for one over 30 characters', async () => {
    await renderScreen();
    await fireEvent.changeText(await find(() => nameField()), '   ');
    await fireEvent.changeText(screen.getByLabelText('Child PIN'), '482915');
    expect(disabled('Save sign-in')).toBe(true);
    await fireEvent.changeText(nameField(), 'a'.repeat(31));
    expect(disabled('Save sign-in')).toBe(true);
    await fireEvent.changeText(nameField(), 'a'.repeat(30));
    expect(disabled('Save sign-in')).toBe(false);
    expect(puts('/v1/learners/l2/login')).toHaveLength(0);
  });

  it('says what the form is for, and that any name works', async () => {
    await renderScreen();
    expect(await find(() => screen.getByText(copy.childLoginHow))).toBeTruthy();
    expect(screen.getByText(copy.childLoginNameHint)).toBeTruthy();
  });

  it('answers username_taken with our own line, never the server text', async () => {
    const base = mockApi.getMockImplementation() as (p: string, i?: { method?: string }) => Promise<unknown>;
    mockApi.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === '/v1/learners/l2/login' && init?.method === 'PUT') throw new ApiError(409, 'username_taken', 'That username is taken.');
      return base(path, init);
    });
    await renderScreen();
    await fireEvent.changeText(await find(() => nameField()), 'Star_1');
    await fireEvent.changeText(screen.getByLabelText('Child PIN'), '482915');
    await fireEvent.press(screen.getByLabelText('Save sign-in'));
    expect(await find(() => screen.getByText(copy.childLoginNameTaken))).toBeTruthy();
    expect(screen.queryByText('That username is taken.')).toBeNull();
  });

  it('shows the email and the name the child must type once a sign-in is set', async () => {
    const base = mockApi.getMockImplementation() as (p: string, i?: unknown) => Promise<unknown>;
    mockApi.mockImplementation(async (path: string, init?: unknown) =>
      path === '/v1/learners/l2/login' && !(init as { method?: string } | undefined)?.method ? { username: 'Yusuf Ali' } : base(path, init),
    );
    await renderScreen();
    expect(await find(() => screen.getByText(copy.childLoginEmailLine({ email: 'mum@example.com' })))).toBeTruthy();
    expect(screen.getByText(copy.childLoginNameLine({ name: 'Yusuf Ali' }))).toBeTruthy();
  });
});

describe("Choosing the child's PIN on the parent's phone", () => {
  it('refuses a PIN that is easy to guess on the spot and sends nothing', async () => {
    await renderScreen();
    await fireEvent.changeText(await find(() => screen.getByLabelText(copy.childLoginNameLabel)), 'star_1');
    await fireEvent.changeText(screen.getByLabelText("Child PIN"), '654321');
    expect(await find(() => screen.getByText(copy.parentPinGuessable))).toBeTruthy();
    expect(disabled('Save sign-in')).toBe(true);
    expect(puts('/v1/learners/l2/login')).toHaveLength(0);
  });

  it('saves a PIN that is not easy to guess', async () => {
    await renderScreen();
    await fireEvent.changeText(await find(() => screen.getByLabelText(copy.childLoginNameLabel)), 'star_1');
    await fireEvent.changeText(screen.getByLabelText("Child PIN"), '482915');
    await fireEvent.press(screen.getByLabelText('Save sign-in'));
    await waitFor(() => expect(puts('/v1/learners/l2/login')).toHaveLength(1));
    expect(puts('/v1/learners/l2/login')[0][1].body).toEqual({ username: 'star_1', pin: '482915' });
  });
});

const never = () => new Promise<never>(() => undefined);
const pinRoutes = (onGet: () => unknown) => {
  const base = mockApi.getMockImplementation() as (p: string, i?: { method?: string }) => Promise<unknown>;
  mockApi.mockImplementation(async (path: string, init?: { method?: string }) =>
    path === '/v1/me/parent-pin' && init?.method !== 'PUT' ? onGet() : base(path, init),
  );
};

describe('the Parent PIN card before the server has answered', () => {
  it('says it is checking, and does not offer to choose a PIN', async () => {
    pinRoutes(never);
    await renderScreen();
    expect(await find(() => screen.getByText(copy.parentPinChecking))).toBeTruthy();
    expect(screen.queryByText('Choose a Parent PIN')).toBeNull();
    expect(screen.queryByLabelText('Parent PIN')).toBeNull();
    expect(screen.queryByLabelText('Save Parent PIN')).toBeNull();
  });

  it('says it could not check, with a way to try again, and never the choose form', async () => {
    let fail = true;
    pinRoutes(() => (fail ? Promise.reject(new Error('boom')) : Promise.resolve({ set: true })));
    await renderScreen();
    expect(await find(() => screen.getByText(copy.parentPinCheckFailed))).toBeTruthy();
    expect(screen.queryByText('Choose a Parent PIN')).toBeNull();
    expect(screen.queryByLabelText('Parent PIN')).toBeNull();
    fail = false;
    await fireEvent.press(screen.getAllByLabelText(copy.retry)[0]);
    expect(await find(() => screen.getByLabelText('Change Parent PIN'))).toBeTruthy();
    expect(screen.queryByText(copy.parentPinCheckFailed)).toBeNull();
  });
});

describe('the sign-in card before the server has answered', () => {
  it('says it is checking, and does not offer to set up a sign-in', async () => {
    const base = mockApi.getMockImplementation() as (p: string, i?: unknown) => Promise<unknown>;
    mockApi.mockImplementation(async (path: string, init?: unknown) => (path === '/v1/learners/l2/login' ? never() : base(path, init)));
    await renderScreen();
    expect(await find(() => screen.getByText(copy.childLoginChecking))).toBeTruthy();
    expect(screen.queryByLabelText(copy.childLoginNameLabel)).toBeNull();
    expect(screen.queryByLabelText('Save sign-in')).toBeNull();
  });

  it('says it could not check, with a way to try again, when the answer fails', async () => {
    let fail = true;
    const base = mockApi.getMockImplementation() as (p: string, i?: unknown) => Promise<unknown>;
    mockApi.mockImplementation(async (path: string, init?: unknown) =>
      path === '/v1/learners/l2/login' ? (fail ? Promise.reject(new Error('boom')) : { username: 'star_1' }) : base(path, init),
    );
    await renderScreen();
    expect(await find(() => screen.getByText(copy.childLoginCheckFailed))).toBeTruthy();
    expect(screen.queryByLabelText(copy.childLoginNameLabel)).toBeNull();
    fail = false;
    await fireEvent.press(screen.getAllByLabelText(copy.retry)[0]);
    expect(await find(() => screen.getByLabelText(copy.childLoginChange))).toBeTruthy();
  });
});

describe('changing a Parent PIN that is already set', () => {
  beforeEach(() => {
    pinSet = true;
  });

  it('can be cancelled, back to the read view, with nothing sent', async () => {
    await renderScreen();
    await fireEvent.press(await find(() => screen.getByLabelText('Change Parent PIN')));
    await fireEvent.changeText(screen.getByLabelText('Parent PIN'), '905318');
    await fireEvent.press(screen.getByLabelText(copy.cancel));
    expect(screen.getByLabelText('Change Parent PIN')).toBeTruthy();
    expect(screen.queryByLabelText('Save Parent PIN')).toBeNull();
    expect(puts('/v1/me/parent-pin')).toHaveLength(0);
    // and the typed digits do not come back
    await fireEvent.press(screen.getByLabelText('Change Parent PIN'));
    expect(screen.getByLabelText('Parent PIN').props.value).toBe('');
  });
});

describe('typing a Parent PIN twice', () => {
  it('keeps Save off until the second copy matches, and says when it does not', async () => {
    await renderScreen();
    await fireEvent.changeText(await find(() => screen.getByLabelText('Parent PIN')), '905318');
    expect(disabled('Save Parent PIN')).toBe(true);
    await fireEvent.changeText(screen.getByLabelText(copy.parentPinAgainLabel), '905319');
    expect(screen.getByText(copy.parentPinMismatch)).toBeTruthy();
    expect(disabled('Save Parent PIN')).toBe(true);
    await fireEvent.changeText(screen.getByLabelText(copy.parentPinAgainLabel), '905318');
    expect(screen.queryByText(copy.parentPinMismatch)).toBeNull();
    expect(disabled('Save Parent PIN')).toBe(false);
  });

  it('does not nag about a mismatch while the second copy is still being typed', async () => {
    await renderScreen();
    await fireEvent.changeText(await find(() => screen.getByLabelText('Parent PIN')), '905318');
    await fireEvent.changeText(screen.getByLabelText(copy.parentPinAgainLabel), '9053');
    expect(screen.queryByText(copy.parentPinMismatch)).toBeNull();
  });
});

describe('a save that failed', () => {
  it('stops showing the Parent PIN error as soon as the parent types again', async () => {
    const base = mockApi.getMockImplementation() as (p: string, i?: { method?: string }) => Promise<unknown>;
    mockApi.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === '/v1/me/parent-pin' && init?.method === 'PUT') throw new Error('Server said no');
      return base(path, init);
    });
    await renderScreen();
    await fireEvent.changeText(await find(() => screen.getByLabelText('Parent PIN')), '905318');
    await fireEvent.changeText(screen.getByLabelText(copy.parentPinAgainLabel), '905318');
    await fireEvent.press(screen.getByLabelText('Save Parent PIN'));
    expect(await find(() => screen.getByText('Server said no'))).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Parent PIN'), '90531');
    expect(screen.queryByText('Server said no')).toBeNull();
  });

  it('stops showing the sign-in error as soon as the parent types again', async () => {
    const base = mockApi.getMockImplementation() as (p: string, i?: { method?: string }) => Promise<unknown>;
    mockApi.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === '/v1/learners/l2/login' && init?.method === 'PUT') throw new Error('Name taken');
      return base(path, init);
    });
    await renderScreen();
    await fireEvent.changeText(await find(() => screen.getByLabelText(copy.childLoginNameLabel)), 'star_1');
    await fireEvent.changeText(screen.getByLabelText("Child PIN"), '482915');
    await fireEvent.press(screen.getByLabelText('Save sign-in'));
    expect(await find(() => screen.getByText('Name taken'))).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(copy.childLoginNameLabel), 'star_2');
    expect(screen.queryByText('Name taken')).toBeNull();
  });
});

describe("changing a child's sign-in that is already set", () => {
  it('can be cancelled, back to the read view, with nothing sent', async () => {
    const base = mockApi.getMockImplementation() as (p: string, i?: unknown) => Promise<unknown>;
    mockApi.mockImplementation(async (path: string, init?: unknown) =>
      path === '/v1/learners/l2/login' && !(init as { method?: string } | undefined)?.method ? { username: 'star_1' } : base(path, init),
    );
    await renderScreen();
    await fireEvent.press(await find(() => screen.getByLabelText(copy.childLoginChange)));
    await fireEvent.changeText(screen.getByLabelText(copy.childLoginNameLabel), 'star_9');
    await fireEvent.press(screen.getByLabelText(copy.cancel));
    expect(screen.getByLabelText(copy.childLoginChange)).toBeTruthy();
    expect(screen.queryByLabelText('Save sign-in')).toBeNull();
    expect(puts('/v1/learners/l2/login')).toHaveLength(0);
  });
});
