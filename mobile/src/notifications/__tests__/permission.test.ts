import * as Notifications from 'expo-notifications';
import { ensureNotificationPermission, resetPermissionForTests } from '../permission';

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
}));
const get = Notifications.getPermissionsAsync as jest.Mock;
const request = Notifications.requestPermissionsAsync as jest.Mock;

beforeEach(() => { jest.clearAllMocks(); resetPermissionForTests(); });

it('returns true without asking when already granted', async () => {
  get.mockResolvedValue({ granted: true });
  await expect(ensureNotificationPermission({ ask: true })).resolves.toBe(true);
  expect(request).not.toHaveBeenCalled();
});

it('never prompts when ask is false', async () => {
  get.mockResolvedValue({ granted: false, canAskAgain: true });
  await expect(ensureNotificationPermission({ ask: false })).resolves.toBe(false);
  expect(request).not.toHaveBeenCalled();
});

it('two callers at once share one system prompt', async () => {
  get.mockResolvedValue({ granted: false, canAskAgain: true });
  request.mockResolvedValue({ granted: true });
  const [a, b] = await Promise.all([
    ensureNotificationPermission({ ask: true }),
    ensureNotificationPermission({ ask: true }),
  ]);
  expect([a, b]).toEqual([true, true]);
  expect(request).toHaveBeenCalledTimes(1);
});

it('does not prompt when the system will not ask again', async () => {
  get.mockResolvedValue({ granted: false, canAskAgain: false });
  await expect(ensureNotificationPermission({ ask: true })).resolves.toBe(false);
  expect(request).not.toHaveBeenCalled();
});
