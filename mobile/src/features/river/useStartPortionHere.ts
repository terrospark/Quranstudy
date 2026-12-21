import { useState } from 'react';
import { useSetDailyPortion } from '../../api/family';
import { useActiveLearnerId, useDailyPortion } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useIsChildDevice } from '../../state/childDevice';

/**
 * "Start my Daily Portion here" for one surah: keeps the Learner's amount and moves the start to
 * the surah's first ayah. Null when there is no Learner, the state is not loaded, or the portion
 * is counted in minutes (it has no range). A Learner with no portion yet gets 5 ayat a day.
 * Null on a child's phone too: the Parent sets the Daily Portion, and the server refuses the child.
 */
export function useStartPortionHere(chapterId: number): { label: string; done: boolean; start: () => void } | null {
  const learnerId = useActiveLearnerId();
  const state = useDailyPortion(learnerId).data;
  const save = useSetDailyPortion(learnerId);
  const [saved, setSaved] = useState(false);
  const isChild = useIsChildDevice();
  if (isChild || !learnerId || !state) return null;
  const s = state.settings;
  if (s?.unit === 'minutes') return null;
  const key = `${chapterId}:1`;
  const done = saved || state.portion?.from === key;
  return {
    label: done ? copy.portionStartsHere : copy.startPortionHere,
    done,
    start: () => {
      if (done || save.isPending) return;
      save.mutate(
        {
          unit: s?.unit ?? 'ayahs',
          amount: s?.amount ?? 5,
          reminderTime: s?.reminderTime ?? null,
          timezone: s?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'Africa/Lagos',
          startPosition: key,
        },
        {
          onSuccess: () => {
            setSaved(true);
            void haptics.success();
          },
        },
      );
    },
  };
}
