import type { ReactNode } from 'react';

import type { HintAnchor } from '../../hints/catalog';

/** How the Mushaf moves: one printed page at a time, or one long scroll. */
export type DockMotion = 'pages' | 'scroll';

/** What the centre button shows. */
export type DockPlayState = 'idle' | 'playing' | 'loading';

/** Hands-free scrolling speed; tapping the switch cycles through these. */
export type AutoScrollSpeed = 'off' | 'slow' | 'steady' | 'fast';

/**
 * Everything the dock and the rail draw. Values and callbacks only: nothing here reads settings,
 * navigates or plays audio. A control whose `…Available` flag is false is not rendered at all.
 */
export interface ReaderDockProps {
  /** Pages / Scroll toggle. Hide it in Study with `motionAvailable={false}`. */
  motion: DockMotion;
  onToggleMotion: () => void;
  motionAvailable?: boolean;
  /** Study's word-by-word toggle, drawn in the first slot. Off unless `wordsAvailable`. */
  wordsAvailable?: boolean;
  wordsOn?: boolean;
  onToggleWords?: () => void;
  meaningOn: boolean;
  onToggleMeaning: () => void;
  meaningAvailable?: boolean;
  playState: DockPlayState;
  onPlayPause: () => void;
  playDisabled?: boolean;
  /** The "Aa Page" panel is showing. */
  panelOpen: boolean;
  onTogglePanel: () => void;
  onListen: () => void;
  listenAvailable?: boolean;
  /** Voice commands. Hidden unless `micAvailable` and `onMic` are both given. */
  micAvailable?: boolean;
  onMic?: () => void;
  /** Tap-to-hide chrome: false keeps the dock mounted but hidden and untouchable. Default true. */
  revealed?: boolean;
  /** Opens the dock (and the top bar) again from its folded pill. Without it the dock folds away entirely. */
  onExpand?: () => void;
  /** The control a hint is pointing at; it breathes. Null or omitted: none does. */
  hinted?: HintAnchor | 'listen' | null;
  testID?: string;
}

export interface ReaderDockNativeProps extends ReaderDockProps {
  /** The open "Aa Page" panel, stacked 8pt above the dock. The mic steps aside while it shows. */
  panel?: ReactNode;
}

export interface ReaderRailProps extends ReaderDockProps {
  /**
   * On the iPad spread the paper lives in the header, so the Aa slot can switch tajweed instead:
   * pass both to draw "Aa / Tajweed"; leave them out for "Aa / Page".
   */
  tajweedOn?: boolean;
  onToggleTajweed?: () => void;
}
