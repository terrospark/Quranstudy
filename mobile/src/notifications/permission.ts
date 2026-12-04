import * as Notifications from 'expo-notifications';

let inFlight: Promise<boolean> | null = null;

/**
 * Whether Jariya may show notifications. Only `ask: true` (a person just turned something on) can
 * show the system prompt, and callers at the same moment share one prompt.
 */
export async function ensureNotificationPermission({ ask }: { ask: boolean }): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!ask || current.canAskAgain === false) return false;
  inFlight ??= Notifications.requestPermissionsAsync()
    .then((p) => p.granted)
    .finally(() => { inFlight = null; });
  return inFlight;
}

export function resetPermissionForTests() { inFlight = null; }
