import { useCallback, useRef, useState } from 'react';
import { ApiError } from '../../../api/errors';
import { useUpdateQuranLock } from '../../../api/quranLock';
import { copy } from '../../../copy';
import { quranSelfLockNative } from '../../../native/quranSelfLock';
import { ensureNotificationPermission } from '../../../notifications/permission';
import { clampStart, formatStart } from '../self/useSelfLock';
import { useChildAppearance } from './appearance';
import { setChildLockLearner } from './bridge';
import { FIRM_LOCK_ENABLED, requestStrength, type StrengthProblem } from './strength';
import { syncChildLock } from './syncChild';

export type SetupStep = 'pin' | 'disclosure' | 'permission' | 'apps' | 'jariya' | 'start' | 'saving' | 'done';
export type SetupError = 'needs_pin' | 'denied' | 'cancelled' | 'conflict' | 'jariya' | 'goal' | 'consent' | 'generic';

/** A child's phone has the lock start at 16:00 until the Parent says otherwise. */
export const DEFAULT_CHILD_START_MINUTES = 16 * 60;

/** Why a Firm lock could not be had, when the Soft lock is on offer instead. */
export type SoftOffer = Extract<StrengthProblem, 'not_child' | 'cancelled' | 'conflict'>;
const SOFT_OFFERED: ReadonlySet<StrengthProblem> = new Set(['not_child', 'cancelled', 'conflict']);

const pickerCopy = (title: string) => ({ title, done: copy.done, cancel: copy.cancel });

/**
 * Setting the lock up on the child's own iPhone, one step at a time. The Parent PIN lives only in
 * this hook (a ref), is sent once with the final save, and is never written to storage. Anything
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
  const update = useUpdateQuranLock(learnerId);
  const appearance = useChildAppearance();
  const firm = opts.firm ?? FIRM_LOCK_ENABLED;

  const letGoOfPermission = useCallback(async () => {
    if (!granted.current) return;
    granted.current = false;
    await quranSelfLockNative.clearAll();
    await quranSelfLockNative.giveBackAuthorization();
  }, []);

  const begin = useCallback((value: string) => {
    if (!value) return;
    pin.current = value;
    setError(null);
    setStep('disclosure');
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
      if (picked) setStep('jariya');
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
      await update.mutateAsync({
        enabled: true,
        lockStartTime: formatStart(startMinutes),
        iosStrength: strength,
        acknowledgedPolicy: true,
        parentPin,
      });
      await setChildLockLearner(learnerId);
      await syncChildLock(learnerId, { appearance: await appearance() });
      pin.current = null;
      setStep('done');
    } catch (e) {
      await letGoOfPermission().catch(() => undefined);
      const code = e instanceof ApiError ? e.code : undefined;
      const status = e instanceof ApiError ? e.status : 0;
      if (code === 'wrong_pin' || code === 'locked' || status === 429) {
        pin.current = null;
        setError('needs_pin');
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
