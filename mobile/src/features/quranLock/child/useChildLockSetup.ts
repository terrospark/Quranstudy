import { useCallback, useRef, useState } from 'react';
import { ApiError } from '../../../api/errors';
import { useUpdateQuranLock, verifyParentPin } from '../../../api/quranLock';
import { copy } from '../../../copy';
import { quranSelfLockNative } from '../../../native/quranSelfLock';
import { ensureNotificationPermission } from '../../../notifications/permission';
import { registerQuranLockTask } from '../backgroundTask';
import { clampStart, formatStart } from '../self/useSelfLock';
import { useChildAppearance } from './appearance';
import { setChildLockLearner } from './bridge';
import { FIRM_LOCK_ENABLED, requestStrength, type StrengthProblem } from './strength';
import { phoneStartMinutes } from './model';
import { introduceChildPhone, syncChildLock } from './syncChild';

export type SetupStep = 'pin' | 'disclosure' | 'permission' | 'apps' | 'jariya' | 'start' | 'saving' | 'done';
export type SetupError = 'needs_pin' | 'wrong_pin' | 'locked' | 'denied' | 'cancelled' | 'conflict' | 'jariya' | 'goal' | 'consent' | 'no_apps' | 'generic';

/** A child's phone has the lock start at 16:00 until the Parent says otherwise. */
export const DEFAULT_CHILD_START_MINUTES = 16 * 60;

/** Why a Firm lock could not be had, when the Soft lock is on offer instead. */
export type SoftOffer = Extract<StrengthProblem, 'not_child' | 'cancelled' | 'conflict'>;
const SOFT_OFFERED: ReadonlySet<StrengthProblem> = new Set(['not_child', 'cancelled', 'conflict']);

const pickerCopy = (title: string) => ({ title, done: copy.done, cancel: copy.cancel });

/** What a refused Parent PIN means, or null when the refusal is about something else. */
function pinProblem(e: unknown): Extract<SetupError, 'needs_pin' | 'wrong_pin' | 'locked'> | null {
  if (!(e instanceof ApiError)) return null;
  if (e.code === 'wrong_pin') return 'wrong_pin';
  if (e.code === 'locked' || e.status === 429) return 'locked';
  if (e.code === 'parent_pin_required') return 'needs_pin';
  return null;
}

/**
 * Setting the lock up on the child's own iPhone, one step at a time. The Parent PIN lives only in
 * this hook (a ref) and is never written to storage. The server checks it at the first step, so a
 * mistyped PIN is caught before Apple's permission and the app choice, and again with the final
 * save. Anything
 * that fails after Apple's permission was given lets the permission go again, so a half-set-up
 * phone is never left holding it.
 */
export function useChildLockSetup(learnerId: string, opts: { firm?: boolean } = {}) {
  const [step, setStep] = useState<SetupStep>('pin');
  const [strength, setStrength] = useState<'firm' | 'soft' | null>(null);
  const [startMinutes, setStartMinutes] = useState(DEFAULT_CHILD_START_MINUTES);
  const [error, setError] = useState<SetupError | null>(null);
  const [softOffer, setSoftOffer] = useState<SoftOffer | null>(null);
  const [busy, setBusy] = useState(false);
  const pin = useRef<string | null>(null);
  const granted = useRef(false);
  // `busy` is state, so two taps in the same tick both see it false; this ref closes that gap.
  const checkingPin = useRef(false);
  const update = useUpdateQuranLock(learnerId);
  const appearance = useChildAppearance();
  const firm = opts.firm ?? FIRM_LOCK_ENABLED;

  const letGoOfPermission = useCallback(async () => {
    if (!granted.current) return;
    granted.current = false;
    await quranSelfLockNative.clearAll();
    await quranSelfLockNative.giveBackAuthorization();
  }, []);

  const begin = useCallback(async (value: string) => {
    if (!value || checkingPin.current) return;
    checkingPin.current = true;
    setBusy(true);
    setError(null);
    try {
      await verifyParentPin(value);
      pin.current = value;
      setStep('disclosure');
    } catch (e) {
      pin.current = null;
      setError(pinProblem(e) ?? 'generic');
    } finally {
      checkingPin.current = false;
      setBusy(false);
    }
  }, []);

  const agree = useCallback(() => {
    setError(null);
    setStep('permission');
  }, []);

  const askPermission = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await requestStrength(firm);
      if ('problem' in r) {
        // A Firm lock that Apple would not give is explained, and the Soft lock offered.
        if (firm && SOFT_OFFERED.has(r.problem)) setSoftOffer(r.problem as SoftOffer);
        else setError(r.problem === 'not_child' ? 'generic' : r.problem);
        return;
      }
      granted.current = true;
      setSoftOffer(null);
      setStrength(r.strength);
      setStep('apps');
    } finally {
      setBusy(false);
    }
  }, [firm]);

  /** Carries on with a Soft lock (the owner's permission) after a Firm lock was not possible. */
  const chooseSoft = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await requestStrength(false);
      if ('problem' in r) {
        setSoftOffer(null);
        setError(r.problem === 'not_child' ? 'generic' : r.problem);
        return;
      }
      granted.current = true;
      setSoftOffer(null);
      setStrength('soft');
      setStep('apps');
    } finally {
      setBusy(false);
    }
  }, []);

  const chooseApps = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const picked = await quranSelfLockNative.pickApps(pickerCopy(copy.quranSelfLockPickApps));
      if (!picked) return;
      // Done with nothing chosen answers all zeros: a lock that blocks nothing is not a lock.
      if (picked.apps + picked.categories + picked.websites === 0) {
        setError('no_apps');
        return;
      }
      setStep('jariya');
    } finally {
      setBusy(false);
    }
  }, []);

  const chooseJariya = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const ok = await quranSelfLockNative.pickJariya(pickerCopy(copy.quranSelfLockPickJariya));
      if (!ok) {
        setError('jariya');
        return;
      }
      await ensureNotificationPermission({ ask: true }).catch(() => false);
      setStep('start');
    } finally {
      setBusy(false);
    }
  }, []);

  const setStart = useCallback((minutes: number) => {
    setStartMinutes(clampStart(minutes));
  }, []);

  const finish = useCallback(async () => {
    const parentPin = pin.current;
    if (!parentPin || !strength) return;
    setBusy(true);
    setError(null);
    setStep('saving');
    try {
      // The server must know this is an iPhone before it takes the strength (a phone paired before
      // platforms existed has no platform yet). Best effort: a refusal below says what is wrong.
      await introduceChildPhone(learnerId).catch(() => null);
      const saved = await update.mutateAsync({
        enabled: true,
        lockStartTime: formatStart(startMinutes),
        iosStrength: strength,
        acknowledgedPolicy: true,
        parentPin,
      });
      // The server's own answer is enough to lock this phone: it does not wait for a second call.
      const appearanceNow = await appearance();
      await quranSelfLockNative.configure({
        mode: 'child',
        enabled: saved.enabled,
        // The save answer does not carry the zone; the sync right below sets the converted time.
        startMinutes: phoneStartMinutes(saved.lockStartTime, null, Date.now()),
        lastSyncMs: Date.now(),
        ...appearanceNow,
      });
      await setChildLockLearner(learnerId);
      // The background refresh starts now, not at the next time the app comes to the front.
      void registerQuranLockTask().catch(() => undefined);
      await syncChildLock(learnerId, { appearance: appearanceNow }).catch(() => 'offline');
      pin.current = null;
      setStep('done');
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      const status = e instanceof ApiError ? e.status : 0;
      // A lost answer (no connection, or the server failing) is not a refusal: the server may well
      // have turned the lock on. Keep the app choice and the permission, and let the Learner retry.
      if (e instanceof ApiError && (status === 0 || status >= 500)) {
        setError('generic');
        setStep('start');
        return;
      }
      await letGoOfPermission().catch(() => undefined);
      const problem = pinProblem(e);
      if (problem) {
        pin.current = null;
        setError(problem);
        setStep('pin');
      } else {
        setError(code === 'daily_goal_required' ? 'goal' : code === 'consent_required' ? 'consent' : 'generic');
        setStep('permission');
      }
    } finally {
      setBusy(false);
    }
  }, [appearance, learnerId, letGoOfPermission, startMinutes, strength, update]);

  const cancel = useCallback(async () => {
    pin.current = null;
    await letGoOfPermission().catch(() => undefined);
    setStrength(null);
    setSoftOffer(null);
    setError(null);
    setStep('pin');
  }, [letGoOfPermission]);

  return {
    step,
    strength,
    softOffer,
    startMinutes,
    error,
    busy,
    begin,
    agree,
    askPermission,
    chooseSoft,
    chooseApps,
    chooseJariya,
    setStart,
    finish,
    cancel,
  };
}
