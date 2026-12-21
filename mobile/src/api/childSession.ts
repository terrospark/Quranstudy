import { Platform } from 'react-native';
import { config } from '../config';
import { useChildDevice } from '../state/childDevice';
import { useLearner } from '../state/learner';
import { useWelcome } from '../state/welcome';
import { clearSelfLockLocal } from '../features/quranLock/self/bridge';
import { tidySignInName } from './childLink';
import { ApiError, api } from './client';
import { GENERIC_MESSAGE, OFFLINE_MESSAGE } from './errors';
import { queryClient } from './queryClient';
import { supabase } from './supabase';

interface ChildSessionResponse {
  session: { accessToken: string; refreshToken: string };
  learnerId: string;
}

export const deviceLabel = () => (Platform.OS === 'ios' ? 'iPhone or iPad' : 'Android device');

/** Plain fetch: the person is not signed in yet, so the shared client's token handling is wrong here. */
async function publicPost(path: string, body: object): Promise<ChildSessionResponse> {
  let res: Response;
  try {
    res = await fetch(`${config.apiBaseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline', OFFLINE_MESSAGE);
  }
  const json = (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } };
  if (!res.ok) {
    const msg = res.status < 500 && json.error?.message ? json.error.message : GENERIC_MESSAGE;
    throw new ApiError(res.status, json.error?.code, msg);
  }
  return json as unknown as ChildSessionResponse;
}

/** Stores the session, then marks this phone as a child's. */
async function adopt(r: ChildSessionResponse): Promise<void> {
  // One lock per phone: a Self-lock set up here earlier would fight the child lock.
  clearSelfLockLocal();
  const { error } = await supabase.auth.setSession({
    access_token: r.session.accessToken,
    refresh_token: r.session.refreshToken,
  });
  if (error) throw new ApiError(0, 'session', GENERIC_MESSAGE);
  useChildDevice.getState().set(r.learnerId);
  useLearner.getState().setLearner(r.learnerId);
  useWelcome.getState().skip(); // the first-open questions are for grown-ups
  queryClient.clear();
}

/** Tells the server which kind of phone this is (the lock differs); Android bodies stay as they were. */
const platformField = () => (Platform.OS === 'ios' ? { platform: 'ios' as const } : {});

export const joinWithPairing = async (token: string) =>
  adopt(await publicPost('/v1/pairings/redeem', { token, deviceLabel: deviceLabel(), ...platformField() }));

export const joinWithPin = async (parentEmail: string, username: string, pin: string) =>
  adopt(
    await publicPost('/v1/child/login', {
      parentEmail: parentEmail.trim().toLowerCase(),
      username: tidySignInName(username),
      pin,
      deviceLabel: deviceLabel(),
      ...platformField(),
    }),
  );

/** Only a parent can do this: the server checks the parent PIN, then ends this device's login. */
export async function childSignOut(parentPin: string): Promise<void> {
  await api<void>('/v1/child/sign-out', { method: 'POST', body: { parentPin } });
  // The server already removed this login; ending the local session fires reset, which clears the flag.
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  useChildDevice.getState().set(null);
}
