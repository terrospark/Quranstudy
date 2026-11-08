import { create } from 'zustand';

const TUCK_AFTER_Y = 60;
const DELTA = 24;

interface TabBarState {
  tucked: boolean;
  /** Scroll position where the current down or up run started. */
  anchor: number;
  onScroll: (y: number) => void;
  expand: () => void;
}

export const useTabBar = create<TabBarState>()((set, get) => ({
  tucked: false,
  anchor: 0,
  onScroll: (y) => {
    const { tucked, anchor } = get();
    if (y <= 0) {
      if (tucked || anchor !== 0) set({ tucked: false, anchor: 0 });
      return;
    }
    if (!tucked) {
      if (y < anchor) set({ anchor: y });
      else if (y > TUCK_AFTER_Y && y - anchor > DELTA) set({ tucked: true, anchor: y });
    } else if (y > anchor) {
      set({ anchor: y });
    } else if (anchor - y > DELTA) {
      set({ tucked: false, anchor: y });
    }
  },
  expand: () => set({ tucked: false }),
}));
