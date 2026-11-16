import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Divider, HStack, Image, Picker, Spacer, Text, Toggle, VStack } from '@expo/ui/swift-ui';
import { accessibilityElement, accessibilityLabel, foregroundStyle, frame, padding, pickerStyle, tag, tint } from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
import { useActiveLearnerId } from '../../api/queries';
import { useReadingStats } from '../../api/reading';
import { TOTAL_AYAT } from '../../api/types';
import { copy } from '../../copy';
import { APPEARANCES, FAMILIES } from '../../features/settings/options';
import { shareJariya } from '../../features/settings/share';
import { formatCompact, formatPercent } from '../../format';
import { useThemeSettings } from '../../theme/settings';
import { useJariya } from '../../theme/theme';
import { SF } from '../../ui/native/Symbol';
import { SwiftButton, SwiftCard, SwiftScreen, swiftFont, tappable } from '../../ui/swift';
import type { IconName } from '../../ui/icons';
import { useTips } from '../../state/tips';

type RowProps = {
  icon: IconName;
  label: string;
  subtitle?: string;
  onPress?: () => void;
  comingSoon?: boolean;
  trailing?: ReactNode;
  last?: boolean;
};

/** A Sand settings row as SwiftUI: gold icon, label, subtitle; a chevron when it opens something. */
function SwiftRow({ icon, label, subtitle, onPress, comingSoon, trailing, last }: RowProps) {
  const j = useJariya();
  const sub = comingSoon ? (subtitle ? `${subtitle} · ${copy.comingSoon}` : copy.comingSoon) : subtitle;
  const action = comingSoon ? undefined : onPress;
  const a11y = sub ? `${label}, ${sub}` : label;
  return (
    <VStack alignment="leading" spacing={0}>
      <HStack
        spacing={14}
        alignment="center"
        modifiers={[
          frame({ minHeight: 56 }),
          ...(action ? tappable(a11y, action) : [accessibilityElement('ignore'), accessibilityLabel(a11y)]),
        ]}
      >
        <Image systemName={(SF[icon] ?? 'circle') as SFSymbol} size={22} color={comingSoon ? j.muted : j.goldText} />
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('ui', 17), foregroundStyle(comingSoon ? j.muted : j.ink)]}>{label}</Text>
          {sub ? <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.muted)]}>{sub}</Text> : null}
        </VStack>
        <Spacer />
        {trailing}
        {action && !trailing ? <Image systemName="chevron.right" size={16} color={j.gold} /> : null}
      </HStack>
      {last ? null : <Divider modifiers={[padding({ leading: 38 })]} />}
    </VStack>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const j = useJariya();
  return (
    <VStack alignment="leading" spacing={8}>
      <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(j.soft), padding({ horizontal: 8 })]}>{title}</Text>
      <SwiftCard>{children}</SwiftCard>
    </VStack>
  );
}

/** The Settings tab as a SwiftUI screen (spec §6.6 on §4.6): same rows, routes and copy as the React Native one. */
export function SettingsSwift() {
  const j = useJariya();
  const activeId = useActiveLearnerId();
  const stats = useReadingStats(activeId);
  const { family, appearance, reduceGlass, haptics, setFamily, setAppearance, setReduceGlass, setHaptics } = useThemeSettings();
  const share = () => void shareJariya();

  return (
    <SwiftScreen title="Settings" column="narrow" testID="settings-swift">
      <SwiftCard testID="share-banner" tint={j.washes.banner[0] ?? j.card}>
        <Text modifiers={[swiftFont('display', 22), foregroundStyle(j.ink)]}>{copy.shareBannerTitle}</Text>
        <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>{copy.shareBannerBody}</Text>
        <SwiftButton label={copy.shareButton} systemImage="square.and.arrow.up" onPress={share} />
      </SwiftCard>

      <Group title={copy.settingsReading}>
        <SwiftRow icon="book" label={copy.settingsReader} subtitle={copy.settingsReaderHint} onPress={() => router.push('/reader/settings')} />
        <SwiftRow
          icon="target"
          label={copy.settingsDailyGoal}
          onPress={activeId ? () => router.push({ pathname: '/family/daily-goal', params: { id: activeId } }) : undefined}
        />
        <SwiftRow
          icon="star"
          label={copy.settingsCounter}
          subtitle={stats.data ? `${formatCompact(stats.data.points ?? 0)}${copy.pointsSuffix}` : undefined}
          onPress={() => router.navigate('/read')}
        />
        <SwiftRow
          icon="check"
          label={copy.settingsCompletion}
          subtitle={stats.data ? `${formatPercent(stats.data.ayatRead, TOTAL_AYAT)} · ${copy.ofAyat(stats.data.ayatRead, TOTAL_AYAT)}` : undefined}
          onPress={() => router.navigate('/read')}
        />
        <SwiftRow icon="bell" label={copy.settingsNotifications} comingSoon />
        <SwiftRow icon="download" label={copy.settingsDownloads} comingSoon />
        <SwiftRow icon="language" label={copy.settingsLanguage} subtitle={copy.settingsLanguageHint} comingSoon />
        <SwiftRow icon="palette" label={copy.settingsTheme} last />
        <Picker label={copy.settingsTheme} selection={family} onSelectionChange={(v) => setFamily(v as typeof family)} modifiers={[pickerStyle('segmented')]}>
          {FAMILIES.map((o) => (
            <Text key={o.value} modifiers={[tag(o.value), swiftFont('uiMedium', 15)]}>
              {o.label}
            </Text>
          ))}
        </Picker>
        <SwiftRow icon="mode" label={copy.settingsMode} last />
        <Picker label={copy.settingsMode} selection={appearance} onSelectionChange={(v) => setAppearance(v as typeof appearance)} modifiers={[pickerStyle('segmented')]}>
          {APPEARANCES.map((o) => (
            <Text key={o.value} modifiers={[tag(o.value), swiftFont('uiMedium', 15)]}>
              {o.label}
            </Text>
          ))}
        </Picker>
        <SwiftRow
          icon="sparkle"
          label={copy.settingsHaptics}
          subtitle={copy.settingsHapticsHint}
          trailing={<Toggle isOn={haptics} onIsOnChange={setHaptics} modifiers={[tint(j.accent), accessibilityLabel(copy.settingsHaptics)]} />}
        />
        <SwiftRow icon="gear" label={copy.settingsResetTips} subtitle={copy.settingsResetTipsHint} onPress={() => useTips.getState().reset()} />
        <SwiftRow
          icon="glass"
          label={copy.settingsReduceGlass}
          subtitle={copy.settingsReduceGlassHint}
          last
          trailing={<Toggle isOn={reduceGlass} onIsOnChange={setReduceGlass} modifiers={[tint(j.accent), accessibilityLabel(copy.settingsReduceGlass)]} />}
        />
      </Group>

      <Group title={copy.settingsCommunity}>
        <SwiftRow icon="people" label={copy.settingsFeedback} subtitle={copy.settingsFeedbackHint} comingSoon />
        <SwiftRow icon="mail" label={copy.settingsContact} subtitle={copy.settingsContactHint} comingSoon last />
      </Group>

      <Group title={copy.settingsAboutGroup}>
        <SwiftRow icon="heart" label={copy.settingsRate} comingSoon />
        <SwiftRow icon="share" label={copy.settingsShare} onPress={share} />
        <SwiftRow icon="sparkle" label={copy.settingsWhatsNew} onPress={() => router.push('/account/whats-new')} />
        <SwiftRow icon="lock" label={copy.settingsPrivacy} onPress={() => router.push('/account/privacy')} />
        <SwiftRow icon="file" label={copy.settingsTerms} comingSoon />
        <SwiftRow icon="info" label={copy.settingsAcknowledgements} onPress={() => router.push('/account/about')} last />
      </Group>

      <Group title={copy.settingsProfileGroup}>
        <SwiftRow icon="person" label={copy.settingsProfile} subtitle={copy.settingsProfileHint} onPress={() => router.push('/account/profile')} />
        <SwiftRow icon="profiles" label={copy.settingsFamily} onPress={() => router.navigate('/family')} last />
      </Group>
    </SwiftScreen>
  );
}
