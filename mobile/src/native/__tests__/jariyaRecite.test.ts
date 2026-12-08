import { requireOptionalNativeModule } from 'expo-modules-core';

import type { SymbolEvent } from '../../features/recite/engine/types';
import {
  hasReciteEngine,
  loadReference,
  micPermission,
  onStopped,
  onSymbols,
  prepareRecite,
  requestMic,
  startListening,
  stopListening,
} from '../jariyaRecite';

jest.mock('expo-modules-core', () => ({
  ...jest.requireActual('expo-modules-core'),
  requireOptionalNativeModule: jest.fn(),
}));

const requireModule = requireOptionalNativeModule as jest.Mock;

type Listener = (e: unknown) => void;

function fakeNative() {
  const listeners: Record<string, Listener[]> = {};
  const native = {
    prepare: jest.fn(async () => true),
    micPermission: jest.fn(async () => 'granted'),
    requestMic: jest.fn(async () => 'granted'),
    start: jest.fn(async () => undefined),
    stop: jest.fn(),
    loadReference: jest.fn(async (chapter: number) => `{"chapter":${chapter}}`),
    addListener: jest.fn((name: string, fn: Listener) => {
      (listeners[name] ??= []).push(fn);
      return {
        remove: () => {
          listeners[name] = listeners[name].filter((f) => f !== fn);
        },
      };
    }),
    emit(name: string, e: unknown) {
      for (const fn of listeners[name] ?? []) fn(e);
    },
  };
  return native;
}

afterEach(() => {
  requireModule.mockReset();
});

test('without the native module every call is safe and reports unavailable', async () => {
  requireModule.mockReturnValue(null);

  expect(hasReciteEngine()).toBe(false);
  await expect(prepareRecite()).resolves.toBe(false);
  await expect(micPermission()).resolves.toBe('denied');
  await expect(requestMic()).resolves.toBe('denied');
  await expect(startListening()).rejects.toThrow();
  expect(() => stopListening()).not.toThrow();
  await expect(loadReference(1)).rejects.toThrow();
  const symbols = jest.fn();
  const sub = onSymbols(symbols);
  expect(() => sub.remove()).not.toThrow();
  const stopped = jest.fn();
  expect(() => onStopped(stopped).remove()).not.toThrow();
});

test('a native module that fails to load the model reports unavailable', async () => {
  const native = fakeNative();
  native.prepare.mockRejectedValue(new Error('no model'));
  requireModule.mockReturnValue(native);

  expect(hasReciteEngine()).toBe(true);
  await expect(prepareRecite()).resolves.toBe(false);
});

test('onSymbols forwards events unchanged', () => {
  const native = fakeNative();
  requireModule.mockReturnValue(native);
  const event: SymbolEvent = {
    windowStartMs: 250,
    windowEndMs: 3250,
    emittedMs: 3250,
    symbols: [{ s: 'ب', p: 0.9, tMs: 410 }],
  };
  const got: SymbolEvent[] = [];

  const sub = onSymbols((e) => got.push(e));
  native.emit('onSymbols', event);
  sub.remove();
  native.emit('onSymbols', event);

  expect(got).toHaveLength(1);
  expect(got[0]).toBe(event);
});

test('onStopped forwards the reason', () => {
  const native = fakeNative();
  requireModule.mockReturnValue(native);
  const fn = jest.fn();

  onStopped(fn);
  native.emit('onStopped', { reason: 'interrupted' });

  expect(fn).toHaveBeenCalledWith({ reason: 'interrupted' });
});

test('loadReference passes the chapter through', async () => {
  const native = fakeNative();
  requireModule.mockReturnValue(native);

  await expect(loadReference(0)).resolves.toBe('{"chapter":0}');
  await expect(loadReference(114)).resolves.toBe('{"chapter":114}');
  expect(native.loadReference.mock.calls).toEqual([[0], [114]]);
});

test('calls reach the native module', async () => {
  const native = fakeNative();
  requireModule.mockReturnValue(native);

  await expect(prepareRecite()).resolves.toBe(true);
  await expect(micPermission()).resolves.toBe('granted');
  await expect(requestMic()).resolves.toBe('granted');
  await expect(startListening()).resolves.toBeUndefined();
  stopListening();

  expect(native.start).toHaveBeenCalledTimes(1);
  expect(native.stop).toHaveBeenCalledTimes(1);
});
