import { useState } from 'react';
import { useScreenFocused } from './a11y';

/**
 * True from the first render in which the enclosing screen is focused, and from then on.
 * Tab screens mount at launch; a heavy body behind this hook mounts when its tab is first seen.
 */
export function useFirstFocus(): boolean {
  const focused = useScreenFocused();
  const [seen, setSeen] = useState(focused);
  // A render-phase update of this component's own state: React re-runs it at once, no extra commit.
  if (focused && !seen) setSeen(true);
  return seen || focused;
}
