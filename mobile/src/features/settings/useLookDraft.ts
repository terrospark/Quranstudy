import { useCallback, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { haptics } from '../../haptics';
import { RECIPES } from '../../theme/dye';
import type { Family } from '../../theme/palettes';
import { asColour, type Look, lookOf, useThemeSettings } from '../../theme/settings';
import { trimOf } from './lookName';
import { useThrottled } from './throttled';

/** A colour on its way from a drag, and what the picker does to show it once it lands. */
interface Dragged {
  hex: string;
  shown?: () => void;
}

const sameLook = (a: Look, b: Look) => (Object.keys(a) as (keyof Look)[]).every((k) => a[k] === b[k]);

/**
 * The Customise screen's draft: choices change the preview only, Apply saves them all at once,
 * Undo goes back to what is saved. Shared by the React Native and SwiftUI screens.
 */
export function useLookDraft() {
  const savedLook = useThemeSettings(useShallow(lookOf));
  const [draft, setDraft] = useState<Look>(savedLook);
  const dirty = !sameLook(draft, savedLook);
  /** Goes up whenever the colour changes by anything but the picker, which then starts afresh from it. */
  const [turn, setTurn] = useState(0);
  const drag = useThrottled(({ hex, shown }: Dragged) => {
    const colour = asColour(hex);
    if (colour) setDraft((d) => ({ ...d, colour }));
    shown?.();
  });
  /** Every choice but a drag drops the dragged colour still waiting, so it cannot land on top. */
  const settle = () => {
    drag.cancel();
    setTurn((t) => t + 1);
  };

  const set = <K extends keyof Look>(key: K, value: Look[K]) => {
    void haptics.select();
    setDraft((d) => ({ ...d, [key]: value }));
  };
  /** A ready-made theme is a whole recipe, so it takes the place of a picked colour and ornament. */
  const setFamily = (family: Family) => {
    void haptics.select();
    settle();
    setDraft((d) => ({ ...d, family, colour: null, trim: null }));
  };
  /** One of the named colours. */
  const setColour = (value: string) => {
    const colour = asColour(value);
    if (!colour) return;
    settle();
    setDraft((d) => ({ ...d, colour }));
  };
  /** Any colour, from a picker: called many times a second, so it is thinned out. */
  const dragColour = useCallback((hex: string, shown?: () => void) => drag.call({ hex, shown }), [drag]);
  /** Saves what the picker shows, even a dragged colour that has not reached the draft yet. */
  const apply = () => {
    const late = drag.take();
    const colour = asColour(late?.hex);
    const next = colour ? { ...draft, colour } : draft;
    if (colour) setDraft(next);
    late?.shown?.();
    useThemeSettings.getState().applyLook(next);
    void haptics.select();
  };
  const undo = () => {
    settle();
    setDraft(savedLook);
  };

  return {
    draft,
    dirty,
    /** The colour the draft is dyed with, picked or the ready-made theme's own. */
    colour: draft.colour ?? RECIPES[draft.family].colour,
    /** The ornament showing, picked or the recipe's own. */
    trim: trimOf(draft),
    set,
    setFamily,
    setColour,
    dragColour,
    turn,
    reset: () => setFamily('lapis'),
    apply,
    undo,
  };
}
