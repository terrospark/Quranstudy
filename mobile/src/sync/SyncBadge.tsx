import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../ui/AccessibleText';
import { t } from '../i18n/store';
import { useJariya } from '../theme/theme';
import { usePendingSyncCount } from './usePendingSyncCount';

/**
 * Small "N pending" chip. Shows only when offline writes are waiting to sync. Does NOT
 * start a drain — useOutboxDrain at the app root already does that.
 */
export function SyncBadge() {
  const j = useJariya();
  const count = usePendingSyncCount();
  if (count <= 0) return null;
  return (
    <View
      testID="sync-pending-badge"
      accessibilityLabel={t('progress.waitingToSync', { n: count })}
      style={[styles.badge, { backgroundColor: j.goldBadge }]}
    >
      <Text style={[styles.text, { color: j.ink }]}>{count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    marginLeft: 8,
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
  },
});
