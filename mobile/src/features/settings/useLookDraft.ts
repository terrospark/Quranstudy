import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { haptics } from '../../haptics';
import { type Look, lookOf, useThemeSettings } from '../../theme/settings';
import { PRESETS, type PresetId, presetOf, sameLook } from './presets';

/**
 * The Customise screen's draft: choices change the preview only, Apply saves them all at once,
 * Undo goes back to what is saved. Shared by the React Native and SwiftUI screens.
 */
export function useLookDraft() {
  const savedLook = useThemeSettings(useShallow(lookOf));
  const [draft, setDraft] = useState<Look>(savedLook);
  const dirty = !sameLook(draft, savedLook);

  const set = <K extends keyof Look>(key: K, value: Look[K]) => {
    void haptics.select();
    setDraft((d) => ({ ...d, [key]: value }));
  };
  const pick = (id: PresetId) => {
    void haptics.select();
    setDraft(PRESETS[id]);
  };
  const apply = () => {
    useThemeSettings.getState().applyLook(draft);
    void haptics.select();
  };
  const undo = () => setDraft(savedLook);

  return { draft, dirty, preset: presetOf(draft), set, pick, apply, undo };
}
