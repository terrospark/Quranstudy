import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet } from 'react-native';
import { copy } from '../copy';
import { useJariya } from '../theme/theme';
import { AccessibleText as Text } from './AccessibleText';

export interface ActionMenuItem {
  title: string;
  run: () => void;
}

type Show = (items: ActionMenuItem[] | null) => void;
let show: Show | null = null;

/**
 * A list of actions ending in Cancel, drawn by the app itself. For places with no system
 * action sheet: the browser (Alert shows nothing there) and Android (its alert holds 3 buttons).
 * Needs <ActionMenuHost /> mounted once, at the root.
 */
export function openActionMenu(items: ActionMenuItem[]): void {
  show?.(items);
}

export function ActionMenuHost() {
  const j = useJariya();
  const [items, setItems] = useState<ActionMenuItem[] | null>(null);
  useEffect(() => {
    show = setItems;
    return () => {
      if (show === setItems) show = null;
    };
  }, []);
  const close = () => setItems(null);
  const pick = (item: ActionMenuItem) => {
    close();
    item.run();
  };
  return (
    <Modal visible={!!items} transparent animationType="fade" onRequestClose={close}>
      <Pressable testID="action-menu-scrim" accessibilityLabel={copy.cancel} onPress={close} style={styles.scrim}>
        <Pressable testID="action-menu" accessibilityRole="menu" onPress={() => undefined} style={[styles.card, { backgroundColor: j.sheet, borderColor: j.cardBorder }]}>
          {(items ?? []).map((item, i) => (
            <Pressable
              key={`${i}-${item.title}`}
              accessibilityRole="menuitem"
              onPress={() => pick(item)}
              style={({ pressed }) => [styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: j.outline }, pressed && { backgroundColor: j.card }]}
            >
              <Text style={[styles.label, { color: j.ink }]}>{item.title}</Text>
            </Pressable>
          ))}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={close}
          style={({ pressed }) => [styles.card, styles.row, { backgroundColor: pressed ? j.card : j.sheet, borderColor: j.cardBorder }]}
        >
          <Text style={[styles.label, styles.cancel, { color: j.accent }]}>{copy.cancel}</Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', padding: 12, gap: 8, backgroundColor: 'rgba(0,0,0,0.4)' },
  card: { width: '100%', maxWidth: 420, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { minHeight: 52, paddingHorizontal: 16, justifyContent: 'center' },
  label: { fontSize: 17, textAlign: 'center' },
  cancel: { fontWeight: '600' },
});
