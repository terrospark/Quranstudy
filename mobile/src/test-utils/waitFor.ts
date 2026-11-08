import { act } from '@testing-library/react-native';

const fakeTimersOn = () => 'clock' in setTimeout;

/**
 * RTL's waitFor deadlocks with react-query here, so poll inside act instead.
 * expo-router's renderRouter installs jest fake timers, so advance those when active.
 */
export async function waitFor(check: () => void, tries = 50): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      check();
      return;
    } catch (e) {
      if (i >= tries) throw e;
      await act(async () => {
        if (fakeTimersOn()) await jest.advanceTimersByTimeAsync(10);
        else await new Promise<void>((r) => setTimeout(r, 10));
      });
    }
  }
}
