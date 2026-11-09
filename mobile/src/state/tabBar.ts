import { makeMutable, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { create } from 'zustand';

const TUCK_AFTER_Y = 60;
const DELTA = 24;

/** UI-thread tuck state: 0 open, 1 tucked. Written by onScrollWorklet, read by animations. */
export const tabBarTuck: SharedValue<number> = makeMutable(0);
/** UI-thread copy of the scroll position where the current down or up run started. */
const uiAnchor = makeMutable(0);

/** The tuck rule, shared by the JS and the UI-thread paths. */
function nextTuck(tucked: boolean, anchor: number, y: number): { tucked: boolean; anchor: number } {
  'worklet';
  if (y <= 0) return { tucked: false, anchor: 0 };
  if (!tucked) {
    if (y < anchor) return { tucked, anchor: y };
    if (y > TUCK_AFTER_Y && y - anchor > DELTA) return { tucked: true, anchor: y };
    return { tucked, anchor };
  }
  if (y > anchor) return { tucked, anchor: y };
  if (anchor - y > DELTA) return { tucked: false, anchor: y };
  return { tucked, anchor };
}

interface TabBarState {
  /** For React readers; changes only when the bar tucks or opens. */
  tucked: boolean;
  /** Scroll position where the current down or up run started (JS path). */
  anchor: number;
  tuckProgress: SharedValue<number>;
  /** JS-thread scroll feed. Scroll views should prefer onScrollWorklet. */
  onScroll: (y: number) => void;
  onScrollWorklet: (y: number) => void;
  expand: () => void;
}

const setTucked = (tucked: boolean) => useTabBar.setState({ tucked });

/**
 * Feeds a scroll position on the UI thread. Crosses to JS only when the bar
 * tucks or opens, so scrolling does not re-render React readers every frame.
 */
export function onScrollWorklet(y: number) {
  'worklet';
  const was = tabBarTuck.value === 1;
  const next = nextTuck(was, uiAnchor.value, y);
  uiAnchor.value = next.anchor;
  if (next.tucked !== was) {
    tabBarTuck.value = next.tucked ? 1 : 0;
    scheduleOnRN(setTucked, next.tucked);
  }
}

export const useTabBar = create<TabBarState>()((set, get) => ({
  tucked: false,
  anchor: 0,
  tuckProgress: tabBarTuck,
  onScroll: (y) => {
    const { tucked, anchor } = get();
    const next = nextTuck(tucked, anchor, y);
    if (next.tucked !== tucked || next.anchor !== anchor) set(next);
    tabBarTuck.value = next.tucked ? 1 : 0;
    uiAnchor.value = next.anchor;
  },
  onScrollWorklet,
  expand: () => {
    tabBarTuck.value = 0;
    set({ tucked: false });
  },
}));

/** Back to open with no scroll run, on both threads (tests). */
export function resetTabBar() {
  tabBarTuck.value = 0;
  uiAnchor.value = 0;
  useTabBar.setState({ tucked: false, anchor: 0 });
}
