import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface ChildDeviceState {
  /** Set while this phone is signed in as a child (by QR code, or the parent email with a name and PIN). */
  learnerId: string | null;
  set: (learnerId: string | null) => void;
}

export const useChildDevice = create<ChildDeviceState>()(
  persist((set) => ({ learnerId: null, set: (learnerId) => set({ learnerId }) }), {
    name: 'jariya.child-device',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (s) => ({ learnerId: s.learnerId }),
  }),
);

/** True on a phone that a parent has signed a child into: no account settings, family or sign-up. */
export const useIsChildDevice = (): boolean => useChildDevice((s) => s.learnerId !== null);
