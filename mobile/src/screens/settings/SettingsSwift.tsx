import { router } from '../../navigation/router';
import { useState, type ReactNode } from 'react';
import { Divider, HStack, Image, Spacer, Text, Toggle, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityElement,
  accessibilityHidden,
  accessibilityLabel,
  foregroundStyle,
  frame,
  padding,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
import { copy } from '../../copy';
import { GuestAccountCard } from '../../features/guest/GuestCards';
import { settingsSections, useSettingsFilter } from '../../features/settings/sections';
import { useSettingsGroups } from '../../features/settings/settingsGroups';
import { SettingsLookCard } from '../../features/settings/SettingsLook';
import { SettingsCard, type SettingsItem } from '../../features/settings/SettingsParts';
import { settingsText } from '../../features/settings/settingsText';
import { ReminderSettingsSwift } from '../../features/settings/swift/ReminderSettingsSwift';
import { useJariya } from '../../theme/theme';
import { SF } from '../../ui/native/Symbol';
import { SwiftCard, SwiftIconButton, SwiftRNHostView, SwiftScreen, SwiftSectionLabel, swiftFont, tappable } from '../../ui/swift';
import { SwiftChips } from '../../ui/swift/SwiftChips';
import type { IconName } from '../../ui/icons';

type RowProps = {
  icon: IconName;
  label: string;
  subtitle?: string;
  onPress?: () => void;
  trailing?: ReactNode;
  last?: boolean;
};

/** A paper settings row as SwiftUI: monochrome icon, wrapping text and a quiet chevron. */
export function SwiftRow({ icon, label, subtitle, onPress, trailing, last }: RowProps) {
  const j = useJariya();
  const a11y = subtitle ? `${label}, ${subtitle}` : label;
  // Said once for the row's words. A trailing switch or button stays its own element, or VoiceOver cannot reach it.
  const words = [accessibilityElement('ignore'), accessibilityLabel(a11y)];
  return (
    <VStack alignment="leading" spacing={0}>
      <HStack
        spacing={14}
        alignment="center"
        modifiers={[
          frame({ minHeight: 56 }),
          ...(onPress ? tappable(a11y, onPress) : trailing ? [] : words),
        ]}
      >
        <Image systemName={(SF[icon] ?? 'circle') as SFSymbol} size={22} color={j.ink} modifiers={[accessibilityHidden(true)]} />
        <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' }), ...(trailing && !onPress ? words : [])]}>
          <Text modifiers={[swiftFont('ui', 17), foregroundStyle(j.ink)]}>{label}</Text>
          {subtitle ? <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.muted)]}>{subtitle}</Text> : null}
        </VStack>
        <Spacer />
        {trailing}
        {onPress && !trailing ? <Image systemName="chevron.forward" size={16} color={j.ink} /> : null}
      </HStack>
      {last ? null : <Divider modifiers={[padding({ leading: 38 })]} />}
    </VStack>
  );
}

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <VStack alignment="leading" spacing={8}>
      <SwiftSectionLabel>{title}</SwiftSectionLabel>
      <SwiftCard>{children}</SwiftCard>
    </VStack>
  );
}

export function Choice({ label, children, last }: { label: string; children: ReactNode; last?: boolean }) {
  const j = useJariya();
  return (
    <VStack alignment="leading" spacing={8} modifiers={[padding({ vertical: 8 }), frame({ maxWidth: Infinity })]}>
      <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink)]}>{label}</Text>
      {children}
      {last ? null : <Divider />}
    </VStack>
  );
}

/** One settings item as a SwiftUI row: a switch, the current value, or a plain link. */
function SwiftItem({ item, last }: { item: SettingsItem; last: boolean }) {
  const j = useJariya();
  const trailing = item.toggle ? (
    <Toggle
      isOn={item.toggle.on}
      onIsOnChange={item.toggle.set}
      modifiers={[tint(j.accent), accessibilityLabel(item.label)]}
    />
  ) : item.value ? (
    <HStack spacing={6}>
      <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.muted)]}>{item.value}</Text>
      {item.onPress ? <Image systemName={item.expanded ? 'chevron.down' : 'chevron.forward'} size={14} color={j.muted} /> : null}
    </HStack>
  ) : item.expanded !== undefined ? (
    <Image systemName={item.expanded ? 'chevron.down' : 'chevron.forward'} size={14} color={j.muted} />
  ) : undefined;
  return (
    <SwiftRow
      icon={item.icon}
      label={item.label}
      subtitle={item.hint}
      onPress={item.onPress}
      trailing={trailing}
      last={last}
    />
  );
}

/** The Settings screen as SwiftUI. Rows come from useSettingsGroups, shared with the React Native screen. */
export function SettingsSwift() {
  const j = useJariya();
  const { filter, choose, shows } = useSettingsFilter();
  const [timesOpen, setTimesOpen] = useState(false);
  const { guest, groups, version } = useSettingsGroups({ open: timesOpen, toggle: () => setTimesOpen((o) => !o) });

  return (
    <SwiftScreen
      title={copy.settingsTitle}
      column="narrow"
      pushed
      testID="settings-swift"
      leading={
        <SwiftIconButton
          systemImage="chevron.backward"
          label={settingsText.back}
          hitArea
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/today'))}
        />
      }
    >
      <SwiftChips label={copy.settingsFilter} options={settingsSections()} value={filter} onChange={choose} />

      {shows('look') ? (
        <VStack alignment="leading" spacing={8}>
          <SwiftSectionLabel>{copy.settingsFilterLook}</SwiftSectionLabel>
          <SwiftRNHostView>
            <SettingsCard>
              <SettingsLookCard />
            </SettingsCard>
          </SwiftRNHostView>
        </VStack>
      ) : null}

      {groups.map((group) => {
        if (!shows(group.id)) return null;
        if (group.id === 'family' && guest) {
          return (
            <SwiftRNHostView key={group.id}>
              <GuestAccountCard />
            </SwiftRNHostView>
          );
        }
        if (group.items.length === 0) return null;
        return (
          <VStack key={group.id} alignment="leading" spacing={12}>
            <Group title={group.title}>
              {group.items.map((item, i) => (
                <SwiftItem key={item.id} item={item} last={i === group.items.length - 1} />
              ))}
            </Group>
            {group.id === 'reminders' && timesOpen ? <ReminderSettingsSwift /> : null}
          </VStack>
        );
      })}

      {shows('about') ? (
        <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted), frame({ maxWidth: Infinity }), padding({ vertical: 8 })]}>
          {`${settingsText.footerBy}\n${copy.settingsAppVersionValue(version)}`}
        </Text>
      ) : null}
    </SwiftScreen>
  );
}
