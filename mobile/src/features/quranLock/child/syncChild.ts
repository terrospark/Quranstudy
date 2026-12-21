// The child lock's sync (Quran Lock on a Child Device's iPhone): fetch the Parent's rules from the
// server and copy them to the phone's Screen Time module. Android has its own, in ../sync.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, ApiError } from '../../../api/client';
import { quranSelfLockNative, type SelfLockConfig } from '../../../native/quranSelfLock';
import { drainOutbox } from '../../../sync/drain';
import { currentUserId } from '../../../sync/identity';
import { localDateKey } from '../self/bridge';
import { CHILD_REQUIRE_ADHKAR_KEY, CHILD_REVOKED_KEY, CHILD_TAMPER_KEY, childLockLearner, clearChildLockLocal, setChildLockLearner } from './bridge';
import { childAdhkarCopy } from './shieldCopy';
import { parseChildLockState, phoneStartMinutes, planChildSync, type ChildLockServerState } from './model';

/** What the shield and the notification say; the module keeps what it has when this is left out. */
export interface Appearance {
  copy: SelfLockConfig['copy'];
  colors: SelfLockConfig['colors'];
  notificationsAllowed: boolean;
}

export type ChildSyncResult = 'on' | 'off' | 'let_go' | 'offline';

const has = async (key: string) => (await AsyncStorage.getItem(key).catch(() => null)) !== null;

async function postRevoked(learnerId: string): Promise<boolean> {
  try {
    await api(`/v1/learners/${learnerId}/quran-lock/tamper`, { method: 'POST', body: { type: 'screen_time_revoked' } });
    return true;
  } catch {
    return false;
  }
}

const stateUrl = (learnerId: string) => `/v1/learners/${learnerId}/quran-lock/state?platform=ios`;

/**
 * Tells the server this phone is an iPhone, and reads the lock's state, before any lock is set up
 * here. The server records the platform on that call, and a phone paired before platforms existed
 * cannot be set up until it has. Touches nothing on the phone; null when the server cannot be reached.
 */
export async function introduceChildPhone(learnerId: string): Promise<ChildLockServerState | null> {
  try {
    return parseChildLockState(await api<unknown>(stateUrl(learnerId), {}));
  } catch {
    return null;
  }
}

/**
 * A phone with no stored child lock: introduces it, and when the server says the lock is on for this
 * phone while the phone still holds its app choice and permission (a setup whose answer was lost),
 * takes the lock over and syncs it. 'none' when there is nothing to take over.
 */
export async function adoptChildLock(
  learnerId: string,
  opts: { appearance?: Appearance; now?: () => number } = {},
): Promise<'adopted' | 'none'> {
  if ((await childLockLearner()) !== null) return 'none';
  const server = await introduceChildPhone(learnerId);
  if (!server || !server.enabled || server.reason === 'moved') return 'none';
  const native = await quranSelfLockNative.state();
  const holdsChoice = !!native && native.authorization === 'approved' && native.hasJariya && native.apps + native.categories + native.websites > 0;
  if (!holdsChoice) return 'none';
  await setChildLockLearner(learnerId);
  await syncChildLock(learnerId, opts);
  return 'adopted';
}

/** Without news from the server the saved rules still apply: re-arm the shield and the next wake, change nothing. */
const reapplyStored = () => quranSelfLockNative.reapply().catch(() => undefined);

/**
 * One sync. 'offline' means no rule was changed: lastSyncMs stays as it was, so a phone that cannot
 * reach the server for 24 hours opens (the rules fail open). Only a successful answer refreshes it.
 */
export async function syncChildLock(
  learnerId: string,
  opts: { appearance?: Appearance; now?: () => number } = {},
): Promise<ChildSyncResult> {
  const now = opts.now ?? Date.now;
  try {
    const userId = await currentUserId();
    if (userId) await drainOutbox(userId);
  } catch {
    // The outbox is retried by its own timer; the lock sync goes on.
  }

  let raw: unknown;
  try {
    raw = await api<unknown>(stateUrl(learnerId), {});
  } catch (e) {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
      clearChildLockLocal();
      return 'let_go';
    }
    await reapplyStored();
    return 'offline';
  }
  const server = parseChildLockState(raw);
  if (!server) {
    await reapplyStored();
    return 'offline';
  }

  // Whether the Parent asks for the adhkar too: the phone's finishing tap waits for it (bridge.ts).
  // Only while the lock is on: with it off nothing is shielded, so nothing waits.
  if (server.enabled && server.requireAdhkar) await AsyncStorage.setItem(CHILD_REQUIRE_ADHKAR_KEY, '1').catch(() => {});
  else await AsyncStorage.removeItem(CHILD_REQUIRE_ADHKAR_KEY).catch(() => {});

  // The shield and the reminder name the adhkar when the lock waits for them.
  const appearance =
    opts.appearance && server.enabled && server.requireAdhkar
      ? { ...opts.appearance, copy: { ...opts.appearance.copy, ...childAdhkarCopy() } }
      : opts.appearance;

  const native = await quranSelfLockNative.state();
  const authorization = native?.authorization ?? 'approved';
  if (authorization === 'approved') {
    await AsyncStorage.multiRemove([CHILD_REVOKED_KEY, CHILD_TAMPER_KEY]).catch(() => {});
  }
  const alreadyReported = (await has(CHILD_REVOKED_KEY)) || (await has(CHILD_TAMPER_KEY));

  const plan = planChildSync({
    server,
    authorization,
    nativeDoneToday: native?.doneToday ?? false,
    alreadyReportedRevoked: alreadyReported,
    localNowMs: now(),
    localDateKey: localDateKey(new Date(now())),
  });
  if (plan.kind === 'let_go') {
    clearChildLockLocal();
    return 'let_go';
  }

  if (plan.kind === 'off') {
    await quranSelfLockNative.configure({
      mode: 'child',
      enabled: false,
      startMinutes: phoneStartMinutes(server.lockStartTime, server.timezone, now()),
      lastSyncMs: now(),
      ...appearance,
    });
    return 'off';
  }

  await quranSelfLockNative.configure({
    mode: 'child',
    enabled: true,
    startMinutes: plan.startMinutes,
    openUntilMs: plan.openUntilMs,
    lastSyncMs: now(),
    doneToday: plan.doneToday,
    ...appearance,
  });

  // A removed permission is told to the Parent once; a report that failed waits for the next sync.
  const pending = await has(CHILD_TAMPER_KEY);
  if (plan.reportRevoked || pending) {
    if (await postRevoked(learnerId)) {
      await AsyncStorage.setItem(CHILD_REVOKED_KEY, '1').catch(() => {});
      await AsyncStorage.removeItem(CHILD_TAMPER_KEY).catch(() => {});
    } else {
      await AsyncStorage.setItem(CHILD_TAMPER_KEY, '1').catch(() => {});
    }
  }
  return 'on';
}
