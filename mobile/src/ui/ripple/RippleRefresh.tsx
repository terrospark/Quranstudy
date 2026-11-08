import { RefreshControl, type RefreshControlProps } from 'react-native';
import type { ReactElement } from 'react';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import type { Jariya } from '../../theme/palettes';

/**
 * Pull-to-refresh whose native spinner is hidden. `LargeTitle` shows a `RippleLoader`
 * at the top while its `refreshing` prop is true, so pass the same flag to both.
 */
export function rippleRefreshControl(
  j: Jariya,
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
  const clear = withAlpha(j.bg, 0);
  return <RefreshControl refreshing={refreshing} onRefresh={handle} tintColor={clear} colors={[clear]} />;
}
