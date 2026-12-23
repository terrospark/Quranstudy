// Safe access to the local "JariyaRecite" module (modules/jariya-recite, iOS and Android): the on-device
// recitation listener. The microphone feeds a bundled phoneme model natively; JS only ever receives
// the decoded symbols (SymbolEvent), never audio.
//
// The module exists only in a dev or store build made after it was added. Everywhere else (Expo Go,
// older builds, the web, jest) hasReciteEngine() is false and every call below degrades safely:
// prepareRecite() resolves false, startListening() and loadReference() reject, the rest do nothing.
//
// Caller contract:
// - Check hasReciteEngine() before micPermission() / requestMic(): without the module they answer 'denied',
//   which is not the user's real choice.
// - Await prepareRecite() (and check it resolved true) before startListening(). Otherwise start has to load the
//   model itself, which is slow, and a model failure reads as a start failure.
// - stopListening() may be called at any time, even while startListening() is still pending: native start and stop
//   run in call order, so a stop always wins over an earlier start (that start then resolves without listening).
import { requireOptionalNativeModule } from 'expo-modules-core';

import type { SymbolEvent } from '../features/recite/engine/types';

export type MicPermission = 'granted' | 'denied' | 'undetermined';

export type StoppedReason = 'interrupted' | 'audio' | 'model' | 'quiet';

export interface Subscription {
  remove(): void;
}

interface JariyaReciteNative {
  prepare(): Promise<boolean>;
  micPermission(): Promise<string>;
  requestMic(): Promise<string>;
  start(): Promise<void>;
  stop(): void;
  /** Builds from before the correction player lack it. */
  playCorrection?(url: string): Promise<boolean>;
  loadReference(chapter: number): Promise<string>;
  /** Debug builds only: times the model on the CPU and with Core ML. */
  benchmark?(): Promise<string>;
  addListener(event: 'onSymbols', fn: (e: SymbolEvent) => void): Subscription;
  addListener(event: 'onStopped', fn: (e: { reason: StoppedReason }) => void): Subscription;
}

const noSubscription: Subscription = { remove() {} };

function native(): JariyaReciteNative | null {
  try {
    return requireOptionalNativeModule<JariyaReciteNative>('JariyaRecite');
  } catch {
    return null;
  }
}

function unavailable(): Error {
  return new Error('The recitation listener is not in this build');
}

/** Whether this build has the native listener (a build made after it was added). */
export function hasReciteEngine(): boolean {
  return native() != null;
}

/** Loads the model once (later calls are quick). False on any failure, or without the module. */
export async function prepareRecite(): Promise<boolean> {
  const mod = native();
  if (!mod) return false;
  try {
    return (await mod.prepare()) === true;
  } catch {
    return false;
  }
}

/** The microphone permission as it stands, without asking. */
export async function micPermission(): Promise<MicPermission> {
  const mod = native();
  if (!mod) return 'denied';
  try {
    const p = await mod.micPermission();
    return p === 'granted' || p === 'undetermined' ? p : 'denied';
  } catch {
    return 'denied';
  }
}

/** Asks for the microphone (the system asks only the first time). */
export async function requestMic(): Promise<'granted' | 'denied'> {
  const mod = native();
  if (!mod) return 'denied';
  try {
    return (await mod.requestMic()) === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Starts the microphone and the model. Rejects when either cannot start. */
export async function startListening(): Promise<void> {
  const mod = native();
  if (!mod) throw unavailable();
  await mod.start();
}

/**
 * Stops listening; the audio held natively is wiped. Safe to call when not listening. Fire-and-forget: it returns at
 * once, and natively runs after any startListening() still pending (which then does not start the microphone).
 */
export function stopListening(): void {
  try {
    native()?.stop();
  } catch {
    // Nothing to stop.
  }
}

/**
 * Plays a word's recitation to correct the learner while listening goes on: natively, on the listener's own audio
 * session, with the microphone muted for its length so the reciter is not heard as the learner. Resolves false
 * (never rejects) when it could not play or the build has no player.
 */
export async function playCorrection(url: string): Promise<boolean> {
  const mod = native();
  if (!mod?.playCorrection) return false;
  try {
    return await mod.playCorrection(url);
  } catch {
    return false;
  }
}

/** A surah's bundled reference file as JSON text (chapter 0 = the openers). */
export async function loadReference(chapter: number): Promise<string> {
  const mod = native();
  if (!mod) throw unavailable();
  return mod.loadReference(chapter);
}

/** Every analysed window's symbols while listening. */
export function onSymbols(fn: (e: SymbolEvent) => void): Subscription {
  return native()?.addListener('onSymbols', fn) ?? noSubscription;
}

/** Listening stopped on its own: an interruption (call, Siri, another app), an audio failure or a model failure. */
export function onStopped(fn: (e: { reason: StoppedReason }) => void): Subscription {
  return native()?.addListener('onStopped', fn) ?? noSubscription;
}

/**
 * __DEV__ only: a dev-menu item that times the model on this phone (CPU and Core ML) and logs the report to Metro.
 * Timing numbers only; nothing is recorded or heard.
 */
export function addReciteBenchmarkMenuItem(): void {
  if (!__DEV__) return;
  const mod = native();
  if (!mod?.benchmark) {
    console.log(`[recite-bench] not offered: ${mod ? 'no benchmark in this build' : 'no listener in this build'}`);
    return;
  }
  console.log('[recite-bench] ready: shake, then "Recite: time the model"');
  const run = () => {
    console.log('[recite-bench] started (the first run downloads 82 MB)');
    mod.benchmark!().then(
      (report) => console.log(`[recite-bench]\n${report}`),
      (e: unknown) => console.log(`[recite-bench] failed: ${String(e)}`),
    );
  };
  const name = 'Recite: time the model';
  // The dev client's own menu (shake) shows only items registered with expo-dev-menu; React Native's
  // DevSettings item appears in the RN menu. Both are added so it shows in whichever opens.
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const devMenu = require('expo-dev-menu') as { registerDevMenuItems: (items: { name: string; callback: () => void }[]) => Promise<void> };
    void devMenu.registerDevMenuItems([{ name, callback: run }]);
  } catch {
    // no dev client in this build
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DevSettings } = require('react-native') as typeof import('react-native');
  DevSettings.addMenuItem(name, run);
}
