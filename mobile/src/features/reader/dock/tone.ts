import { useJariya } from '../../../theme/theme';

/** The colours the dock and rail draw their controls in. */
export interface DockTone {
  /** An active control's icon and caption, and the mic. */
  accent: string;
  /** An idle control's icon and caption: full ink, so it reads over the glass. */
  muted: string;
  /** The soft pill behind an active control. */
  activeFill: string;
  /** The round Play button and the glyph on it. */
  buttonFill: string;
  buttonInk: string;
}

/**
 * The dock's colours: always the app's look from Customise, on Study and on every Mushaf style.
 * The Mushaf style colours only the page, never the reader's controls.
 */
export function useDockTone(): DockTone {
  const j = useJariya();
  return { accent: j.tintInk, muted: j.ink, activeFill: j.tintFill, buttonFill: j.buttonFill, buttonInk: j.buttonInk };
}
