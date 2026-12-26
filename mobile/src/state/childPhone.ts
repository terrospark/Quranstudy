import { useMe } from '../api/queries';
import { useChildDevice } from './childDevice';

/**
 * Whose phone this is, for deciding what it may change:
 * - 'no': not a Child Device.
 * - 'teen': a Child Device whose own Learner is 13 to 17. It has Settings, without the Parent's rows.
 * - 'younger': a Child Device whose Learner is under 13. No Settings.
 * - 'unknown': a Child Device whose profile is not loaded yet. Shown the same as 'younger', but nothing
 *   already planned on the phone is taken away until the age is known.
 *
 * The Parent's rules (account, family, Daily Portion, Quran Lock, sign-out, mosque finder) follow
 * `useIsChildDevice` and hold at every age.
 */
export type ChildPhone = 'no' | 'teen' | 'younger' | 'unknown';

export function childPhoneOf(childId: string | null, learners: { id: string; ageBand: string }[] | undefined): ChildPhone {
  if (childId === null) return 'no';
  const own = learners?.find((l) => l.id === childId);
  if (!own) return 'unknown';
  return own.ageBand === '13_17' ? 'teen' : 'younger';
}

export function useChildPhone(): ChildPhone {
  const childId = useChildDevice((s) => s.learnerId);
  const { data: me } = useMe();
  return childPhoneOf(childId, me?.learners);
}

/** True where Settings and its reminders are not offered: a Child Device not known to be a teenager's. */
export function useSettingsClosed(): boolean {
  const phone = useChildPhone();
  return phone === 'younger' || phone === 'unknown';
}
