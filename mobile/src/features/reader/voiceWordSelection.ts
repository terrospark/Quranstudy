import { create } from 'zustand';

interface VoiceWordSelectionState {
  location: string | null;
  pendingDirection: 1 | -1 | null;
  select: (location: string) => void;
  requestStep: (direction: 1 | -1) => void;
  clearPendingStep: () => void;
}

export const useVoiceWordSelection = create<VoiceWordSelectionState>((set) => ({
  location: null,
  pendingDirection: null,
  select: (location) => set({ location, pendingDirection: null }),
  requestStep: (pendingDirection) => set({ pendingDirection }),
  clearPendingStep: () => set({ pendingDirection: null }),
}));
