import { create } from 'zustand';

/**
 * Whether anyone is signed in. 'unknown' only before the root layout has read the stored session
 * (it renders nothing until then), so screens see 'in' or 'out'. Guests browse, read and listen
 * without an account; every account-only query waits for 'in'.
 */
export type AuthState = 'unknown' | 'in' | 'out';

export const useAuth = create<{ state: AuthState; set: (state: AuthState) => void }>((set) => ({
  state: 'unknown',
  set: (state) => set({ state }),
}));

/** True once the person is signed in. */
export const useSignedIn = (): boolean => useAuth((s) => s.state === 'in');

/** True for someone using the app without an account (not merely "not loaded yet"). */
export const useIsGuest = (): boolean => useAuth((s) => s.state === 'out');
