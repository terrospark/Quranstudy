import { useCallback, useState } from 'react';
import type { DailyPortionInput } from '../../api/family';
import type { DailyPortionSettings, DailyPortionUnit, MemorizeUnit, PortionWays } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import {
  draftFromSettings,
  draftToInput,
  pickMemorizeUnit,
  pickReadUnit,
  pickWays,
  stepMemorize,
  stepRead,
  type PortionDraft,
} from './portionDraft';

/**
 * The logic of "Your Daily Portion": the draft the Learner edits, and one Save. Nothing is sent until Save,
 * because the way, its units and its amounts only make sense together.
 */
export function usePortionDraft(
  current: DailyPortionSettings | null,
  save: (input: DailyPortionInput) => Promise<unknown>,
  onSaved?: () => void,
) {
  const [draft, setDraft] = useState<PortionDraft>(() => draftFromSettings(current));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Each change is a selection: a light haptic, and a failed Save clears when the Learner edits again.
  const change = useCallback((fn: (d: PortionDraft) => PortionDraft) => {
    void haptics.select();
    setError(null);
    setDraft(fn);
  }, []);

  const submit = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await save(draftToInput(draft, current));
      void haptics.success();
      onSaved?.();
    } catch (e) {
      void haptics.warn();
      setError(e instanceof Error && e.message ? e.message : copy.saveGoalFailed);
    } finally {
      setSaving(false);
    }
  }, [saving, save, draft, current, onSaved]);

  return {
    draft,
    saving,
    error,
    submit,
    setWays: (w: PortionWays) => change((d) => pickWays(d, w)),
    setReadUnit: (u: DailyPortionUnit) => change((d) => pickReadUnit(d, u)),
    setMemorizeUnit: (u: MemorizeUnit) => change((d) => pickMemorizeUnit(d, u)),
    stepRead: (dir: 1 | -1) => change((d) => stepRead(d, dir)),
    stepMemorize: (dir: 1 | -1) => change((d) => stepMemorize(d, dir)),
    startReadAt: (key: string) => change((d) => ({ ...d, readStart: key })),
    startMemorizeAt: (key: string) => change((d) => ({ ...d, memorizeStart: key })),
  };
}
