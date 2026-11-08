import { RefreshControl, type RefreshControlProps } from 'react-native';
import type { ReactElement } from 'react';
import { haptics } from '../../haptics';

/**
 * Pull-to-refresh whose native spinner is hidden. `LargeTitle` shows a `RippleLoader`
 * at the top while its `refreshing` prop is true, so pass the same flag to both.
 */
export function rippleRefreshControl(
  onRefresh: () => void | Promise<unknown>,
  refreshing = false,
): ReactElement<RefreshControlProps> {
  const handle = async () => {
    haptics.refresh();
    try {
      await onRefresh();
    } catch {
      // Screens show their own error card; a failed refresh must not crash the gesture.
    }
  };
  return <RefreshControl refreshing={refreshing} onRefresh={handle} tintColor="transparent" colors={['transparent']} />;
}
