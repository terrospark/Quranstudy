import type { ReactNode } from 'react';
import { HStack, Picker, Text, Toggle } from '@expo/ui/swift-ui';
import { accessibilityLabel, frame, pickerStyle, tag, tint } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../../copy';
import { Group, SwiftRow } from '../../../screens/settings/SettingsSwift';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftIconButton, SwiftLoading, swiftFont } from '../../../ui/swift';
import { useReminderSettings, type ReminderRowModel } from '../../reminders/useReminderSettings';

type Entry = (last: boolean) => ReactNode;

/** The Daily Portion and Review reminder controls as SwiftUI, in the same card style as the prayer alerts. */
export function ReminderSettingsSwift() {
  const j = useJariya();
  const { available, permissionOff, rows, openSystemSettings } = useReminderSettings();

  if (available === 'guest') {
    return (
      <Group title={copy.settingsReminders}>
        <SwiftRow icon="bell" label={copy.reminderGuest} last />
      </Group>
    );
  }
  if (available === 'loading') {
    return (
      <Group title={copy.settingsReminders}>
        <HStack modifiers={[frame({ minHeight: 56 })]}>
          <SwiftLoading label={copy.readLoading} />
        </HStack>
      </Group>
    );
  }

  const entries: Entry[] = [];
  const addRow = (row: ReminderRowModel) => {
    entries.push((last) => (
      <SwiftRow
        key={row.kind}
        icon="bell"
        label={row.label}
        subtitle={row.enabled ? undefined : copy.reminderHint}
        last={last}
        trailing={
          <Toggle
            isOn={row.enabled}
            onIsOnChange={(on) => void row.toggle(on)}
            modifiers={[tint(j.accent), accessibilityLabel(row.label)]}
          />
        }
      />
    ));
    if (!row.enabled) return;
    const current = row.whenOptions.find((o) => o.value === row.whenValue);
    entries.push((last) => (
      <SwiftRow
        key={`${row.kind}-when`}
        icon="bell"
        label={copy.reminderWhen}
        last={last}
        trailing={
          <Picker
            label={current?.label ?? copy.reminderWhen}
            selection={row.whenValue}
            onSelectionChange={(value) => row.setWhen(String(value))}
            modifiers={[pickerStyle('menu'), accessibilityLabel(`${row.label}, ${copy.reminderWhen}`), frame({ minHeight: 44 })]}
          >
            {row.whenOptions.map((option) => (
              <Text key={option.value} modifiers={[tag(option.value), swiftFont('ui', 16)]}>
                {option.label}
              </Text>
            ))}
          </Picker>
        }
      />
    ));
    const time = row.time;
    if (time === null) return;
    entries.push((last) => (
      <SwiftRow
        key={`${row.kind}-time`}
        icon="bell"
        label={time}
        last={last}
        trailing={
          <HStack spacing={4} alignment="center">
            <SwiftIconButton hitArea systemImage="minus" label={`${row.label}, ${copy.reminderEarlier}`} onPress={row.earlier} />
            <SwiftIconButton hitArea systemImage="plus" label={`${row.label}, ${copy.reminderLater}`} onPress={row.later} />
          </HStack>
        }
      />
    ));
  };
  rows.forEach(addRow);
  if (permissionOff) {
    entries.push((last) => (
      <SwiftRow
        key="permission"
        icon="bell"
        label={copy.reminderPermissionOff}
        last={last}
        trailing={<SwiftButton variant="plain" fill={false} label={copy.reminderOpenSettings} onPress={openSystemSettings} />}
      />
    ));
  }

  return <Group title={copy.settingsReminders}>{entries.map((render, i) => render(i === entries.length - 1))}</Group>;
}
