import * as ExpoRouter from 'expo-router';
import { useEffect, useMemo } from 'react';
import { isRepeatTap, settleHeldTaps } from '../ui/tapGuard';

/**
 * expo-router's `router` and `useRouter`, with a tap guard: the same navigation asked for again
 * before the first has shown, or within REPEAT_TAP_MS after (a double tap, or taps that pile up
 * while a screen draws), runs once, so a screen or sheet never opens twice and a Close button
 * never pops two screens.
 *
 * Import these instead of expo-router's own; eslint.config.js enforces it.
 */
export type Router = ReturnType<typeof ExpoRouter.useRouter>;

/** Methods that open, replace or close a screen. Everything else passes straight through. */
const GUARDED = new Set<string>(['push', 'navigate', 'replace', 'linkTo', 'dismissTo', 'back', 'goBack', 'dismiss', 'dismissAll']);

const keyOf = (method: string, args: unknown[]): string => {
  const target = args[0];
  // `back` and `goBack` are one action, as are `navigate` and `linkTo`.
  const name = method === 'goBack' ? 'back' : method === 'linkTo' ? 'navigate' : method;
  return `${name} ${typeof target === 'string' ? target : JSON.stringify(target ?? null)}`;
};

/**
 * Wraps a router, looked up on every call: expo-router fills its exported `router` in place
 * once the navigator mounts, and tests swap it for a mock.
 */
export function guardRouter(current: () => Router): Router {
  return new Proxy({} as Router, {
    get(_target, prop) {
      const real = current() as unknown as Record<PropertyKey, unknown>;
      const value = real[prop];
      if (typeof prop !== 'string' || !GUARDED.has(prop) || typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        if (isRepeatTap(keyOf(prop, args), Date.now(), true)) return undefined;
        return (value as (...a: unknown[]) => unknown).apply(real, args);
      };
    },
  });
}

export const router: Router = guardRouter(() => ExpoRouter.router);

export function useRouter(): Router {
  const real = ExpoRouter.useRouter();
  return useMemo(() => guardRouter(() => real), [real]);
}

/**
 * Mounted once in the root layout: each navigator state change means the navigations asked for
 * have shown, so their repeat window starts from then rather than from the tap.
 */
export function useSettleTapsOnNavigation(): void {
  const ref = ExpoRouter.useNavigationContainerRef();
  useEffect(() => ref.addListener('state', () => settleHeldTaps()), [ref]);
}
