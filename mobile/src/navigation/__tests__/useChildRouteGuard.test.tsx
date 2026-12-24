import { act, renderHook } from '@testing-library/react-native';
import { useChildDevice } from '../../state/childDevice';
import { childMustLeave, useChildRouteGuard } from '../useChildRouteGuard';

let mockPath = '/today';
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));
// The app's router drops a repeated navigation; here every call is counted.
jest.mock('../router', () => ({ router: { replace: (...a: unknown[]) => mockReplace(...a) } }));

const setChild = (id: string | null) => act(async () => useChildDevice.getState().set(id));

beforeEach(async () => {
  mockReplace.mockReset();
  mockPath = '/today';
  await setChild(null);
});

it("names the screens a child's phone must not open", () => {
  for (const p of ['/sign-in', '/child-join', '/welcome', '/setup', '/quran-self-lock', '/prayer/mosques']) {
    expect({ p, leave: childMustLeave(p) }).toEqual({ p, leave: true });
  }
  for (const p of ['/today', '/quran-lock', '/child-menu', '/reader/2', '/language', '/setup-help']) {
    expect({ p, leave: childMustLeave(p) }).toEqual({ p, leave: false });
  }
});

it("sends a child's phone back to Today from sign-in, join, welcome, set-up and the self-lock", async () => {
  await setChild('kid');
  for (const p of ['/sign-in', '/child-join', '/welcome', '/setup', '/quran-self-lock', '/prayer/mosques']) {
    mockReplace.mockReset();
    mockPath = p;
    await renderHook(() => useChildRouteGuard());
    expect({ p, sentTo: mockReplace.mock.calls[0]?.[0] }).toEqual({ p, sentTo: '/today' });
  }
});

it('leaves every other phone alone', async () => {
  mockPath = '/sign-in';
  await renderHook(() => useChildRouteGuard());
  mockPath = '/quran-self-lock';
  await renderHook(() => useChildRouteGuard());
  expect(mockReplace).not.toHaveBeenCalled();
});

it("leaves a child's phone alone on its own screens", async () => {
  await setChild('kid');
  for (const p of ['/today', '/quran-lock', '/child-menu', '/reader/2']) {
    mockPath = p;
    await renderHook(() => useChildRouteGuard());
  }
  expect(mockReplace).not.toHaveBeenCalled();
});

it('lets the join screen finish: the phone becomes a child there, and the screen closes itself', async () => {
  mockPath = '/child-join';
  const { rerender } = await renderHook(() => useChildRouteGuard());
  await setChild('kid');
  expect(mockReplace).not.toHaveBeenCalled();
  // Closing the join screen may show the sign-in screen under it for a moment: that one must go.
  mockPath = '/sign-in';
  await act(async () => rerender({}));
  expect(mockReplace).toHaveBeenCalledWith('/today');
});

it('once signed out by the Parent, the phone can sign in again', async () => {
  await setChild('kid');
  const { rerender } = await renderHook(() => useChildRouteGuard());
  await setChild(null);
  mockPath = '/sign-in';
  await act(async () => rerender({}));
  expect(mockReplace).not.toHaveBeenCalled();
});
