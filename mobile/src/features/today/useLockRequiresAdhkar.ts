import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useIsChildDevice } from '../../state/childDevice';
import { CHILD_REQUIRE_ADHKAR_KEY } from '../quranLock/child/bridge';

/**
 * True on a child's phone while the parent's Quran Lock waits for the morning or evening adhkar
 * ("Adhkar counts too"), whatever the child's own Daily Portion says. The flag is kept by the lock
 * sync, so it is read again whenever the app comes to the front. Other phones ignore it.
 */
export function useLockRequiresAdhkar(): boolean {
  const child = useIsChildDevice();
  const [required, setRequired] = useState(false);
  useEffect(() => {
    if (!child) return;
    let alive = true;
    const read = () => {
      AsyncStorage.getItem(CHILD_REQUIRE_ADHKAR_KEY)
        .then((v) => alive && setRequired(v === '1'))
        .catch(() => {});
    };
    read();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') read();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [child]);
  return child && required;
}
