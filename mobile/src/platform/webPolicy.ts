/**
 * What the browser build leaves out, and where a web session is kept. This is the native copy:
 * every feature is available and the session lives in the device keychain, so nothing here changes
 * the phone app. The browser copy is webPolicy.web.ts.
 */

/** Features that need the phone itself (camera pairing, app blocking, on-device speech, files, alarms). */
export type NativeFeature = 'childSignIn' | 'quranLock' | 'recite' | 'offlineMushaf' | 'reminders';

/** 'tab': the session ends when the browser tab closes. 'device': it stays until Sign out. */
export type SessionMode = 'tab' | 'device';

export const isWeb = false;

/** True when `feature` is not offered on this platform. Always false on a phone. */
export function notOnThisPlatform(_feature: NativeFeature): boolean {
  return false;
}

/** A phone always keeps the session in its keychain. */
export function sessionMode(): SessionMode {
  return 'device';
}

/** The "Keep me signed in on this device" choice. Only the browser asks. */
export function setSessionMode(_mode: SessionMode): void {}
