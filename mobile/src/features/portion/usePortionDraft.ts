import { errorText } from '../../api/errorText';
import { useCallback, useMemo, useState } from 'react';
import type { DailyPortionInput } from '../../api/family';
import type { DailyPortionSettings, DailyPortionUnit, MemorizeUnit, PortionWays } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import {
  draftFromSettings,
  draftToInput,
  pickAdhkar,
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
  // The draft follows the stored settings until the Learner edits something; after that it is theirs.
  const stored = useMemo(() => draftFromSettings(current), [current]);
  const [edited, setEdited] = useState<PortionDraft | null>(null);
  const draft = edited ?? stored;
  // Nothing to save when the draft is the stored settings (a first Daily Portion always can be saved).
  const dirty = !current || (edited !== null && JSON.stringify(edited) !== JSON.stringify(stored));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Each change is a selection: a light haptic, and a failed Save clears when the Learner edits again.
  const change = useCallback((fn: (d: PortionDraft) => PortionDraft) => {
    void haptics.select();
    setError(null);
    setEdited((prev) => fn(prev ?? stored));
  }, [stored]);

  const submit = useCallback(async () => {
    if (saving || !dirty) return;
    setSaving(true);
    setError(null);
    try {
      await save(draftToInput(draft, current));
      void haptics.success();
      onSaved?.();
    } catch (e) {
      void haptics.warn();
      setError(errorText(e, copy.saveGoalFailed));
    } finally {
      setSaving(false);
    }
  }, [saving, dirty, save, draft, current, onSaved]);

  return {
    draft,
    dirty,
    saving,
    error,
    submit,
    setWays: (w: PortionWays) => change((d) => pickWays(d, w)),
    setReadUnit: (u: DailyPortionUnit) => change((d) => pickReadUnit(d, u)),
    setMemorizeUnit: (u: MemorizeUnit) => change((d) => pickMemorizeUnit(d, u)),
    stepRead: (dir: 1 | -1) => change((d) => stepRead(d, dir)),
    stepMemorize: (dir: 1 | -1) => change((d) => stepMemorize(d, dir)),
    setAdhkar: (on: boolean) => change((d) => pickAdhkar(d, on)),
    startReadAt: (key: string) => change((d) => ({ ...d, readStart: key })),
    startMemorizeAt: (key: string) => change((d) => ({ ...d, memorizeStart: key })),
  };
}
