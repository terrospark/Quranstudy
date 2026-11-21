import { create } from 'zustand';
import { usePlayer } from './player';

export type SleepTimerOption = 'off' | 15 | 30 | 60 | 'surah';

interface SleepTimerState {
  option: SleepTimerOption;
  endsAt: number | null;
  remainingMinutes: number | null;
  setOption: (option: SleepTimerOption) => void;
  clear: () => void;
}

let timerHandle: ReturnType<typeof setTimeout> | null = null;
let tickHandle: ReturnType<typeof setInterval> | null = null;

function clearHandles() {
  if (timerHandle !== null) {
    clearTimeout(timerHandle);
    timerHandle = null;
  }
  if (tickHandle !== null) {
    clearInterval(tickHandle);
    tickHandle = null;
  }
}

export const useSleepTimer = create<SleepTimerState>()((set, get) => ({
  option: 'off',
  endsAt: null,
  remainingMinutes: null,
  setOption: (option) => {
    clearHandles();
    if (option === 'off' || option === 'surah') {
      set({ option, endsAt: null, remainingMinutes: null });
      return;
    }
    const durationMs = option * 60 * 1000;
    const endsAt = Date.now() + durationMs;
    set({ option, endsAt, remainingMinutes: option });

    timerHandle = setTimeout(() => {
      clearHandles();
      usePlayer.getState().pause();
      set({ option: 'off', endsAt: null, remainingMinutes: null });
    }, durationMs);

    tickHandle = setInterval(() => {
      const end = get().endsAt;
      if (!end) return;
      const left = Math.max(1, Math.ceil((end - Date.now()) / 60000));
      if (left !== get().remainingMinutes) {
        set({ remainingMinutes: left });
      }
    }, 15000);
  },
  clear: () => {
    clearHandles();
    set({ option: 'off', endsAt: null, remainingMinutes: null });
  },
}));
