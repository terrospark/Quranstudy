import { usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useChildDevice, useIsChildDevice } from '../state/childDevice';
import { router } from './router';

/**
 * Screens a child's phone must not open, whatever link or button asks for them. Signing in as
 * someone else, joining again or the Learner's own self-lock would each let go of the Quran Lock
 * the Parent set up, with no Parent PIN. The Parent signs the phone out from the child menu first.
 * The mosque finder sends an area and opens a maps app, which a child's phone does neither of.
 */
const NOT_ON_A_CHILD_PHONE = ['/sign-in', '/child-join', '/welcome', '/setup', '/quran-self-lock', '/prayer/mosques'];

export const childMustLeave = (pathname: string): boolean =>
  NOT_ON_A_CHILD_PHONE.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/** Mounted once in the root layout. */
export function useChildRouteGuard(): void {
  const isChild = useIsChildDevice();
  const pathname = usePathname();
  // The saved answer is read back after the first draw: until then "not a child" means nothing.
  const [read, setRead] = useState(() => useChildDevice.persist.hasHydrated());
  useEffect(() => useChildDevice.persist.onFinishHydration(() => setRead(true)), []);
  const wasChild = useRef<boolean | null>(null);
  // The screen the phone became a child's on (the join screen): it closes itself.
  const joinedOn = useRef<string | null>(null);

  useEffect(() => {
    if (!read) return;
    if (isChild && wasChild.current === false) joinedOn.current = pathname;
    if (!isChild) joinedOn.current = null;
    wasChild.current = isChild;
    if (isChild && childMustLeave(pathname) && pathname !== joinedOn.current) router.replace('/today');
  }, [read, isChild, pathname]);
}
