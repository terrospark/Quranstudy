import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { haptics } from '../../src/haptics';
import { useJariya } from '../../src/theme/theme';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { ProfileButton } from '../../src/ui/ProfileButton';
import { ShimmerList } from '../../src/ui/Shimmer';
import { useTabContentInset } from '../../src/ui/NowPlaying';
import { TodaySwift } from '../../src/screens/today/TodaySwift';
import { swiftUIScreens } from '../../src/ui/swift/available';
import { useTodayData } from '../../src/features/today/useTodayData';
import { MAX_FONT_SCALE, type } from '../../src/theme/type';

export default function Today() {
  return swiftUIScreens() ? <TodaySwift /> : <TodayNative />;
}

export function TodayNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const data = useTodayData();

  const handleContinue = () => {
    void haptics.select();
    router.push(data.targetPath as never);
  };

  const handleReview = () => {
    void haptics.select();
    router.push('/review');
  };

  const handleReflection = () => {
    if (data.reflectionPath) {
      void haptics.select();
      router.push(data.reflectionPath as never);
    }
  };

  return (
    <ScrollView
      testID="today-native"
      style={[styles.container, { backgroundColor: j.bg }]}
      contentContainerStyle={[styles.content, { paddingBottom: contentInset + 24 }]}
      refreshControl={
        <RefreshControl refreshing={data.refreshing} onRefresh={() => void data.refresh()} tintColor={j.accent} />
      }
    >
      <View style={styles.topRow}>
        <Text style={[styles.dateText, { color: j.quiet }]}>{data.dateFormatted}</Text>
        <ProfileButton />
      </View>

      {data.meFailed && data.meError ? (
        <ErrorCard error={data.meError} onRetry={() => void data.refresh()} />
      ) : data.isLoading ? (
        <View style={styles.pad}>
          <ShimmerList rows={3} rowHeight={70} />
        </View>
      ) : (
        <View style={styles.body}>
          <View style={styles.heroSection} testID="hero-section">
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.heroTitle, { color: j.ink }]}
            >
              {data.heroTitle}
            </Text>
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.heroSubtitle, { color: j.quiet }]}
            >
              {data.heroSubtitle}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={data.buttonLabel}
              onPress={handleContinue}
              style={[styles.continueButton, { backgroundColor: j.buttonFill }]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.continueButtonText, { color: j.buttonInk }]}>
                {data.buttonLabel}
              </Text>
            </Pressable>
          </View>

          <View style={[styles.hairline, { backgroundColor: j.hairline }]} />

          <View
            testID="quarters-row"
            style={styles.quartersRow}
            accessibilityLabel={data.quarters.label}
          >
            <View style={styles.markersRow}>
              {data.quarters.markers.map((filled, i) => (
                <Text
                  key={i}
                  style={[
                    styles.quarterMarker,
                    { color: filled ? j.illumination : j.quiet },
                  ]}
                >
                  {filled ? '۞' : '◇'}
                </Text>
              ))}
            </View>
            <Text style={[styles.quartersLabel, { color: j.quiet }]}>
              {data.quarters.label}
            </Text>
          </View>

          <View style={[styles.hairline, { backgroundColor: j.hairline }]} />

          {data.dueCount > 0 && (
            <Pressable
              testID="due-row"
              accessibilityRole="button"
              accessibilityLabel={data.dueLabel}
              onPress={handleReview}
              style={styles.actionRow}
            >
              <Text style={[styles.actionRowText, { color: j.ink }]}>{data.dueLabel}</Text>
              <Text style={[styles.chevron, { color: j.quiet }]}>›</Text>
            </Pressable>
          )}

          {data.reflectionQuote && (
            <Pressable
              testID="reflection-row"
              accessibilityRole="button"
              accessibilityLabel={`${data.reflectionQuote} ${data.reflectionRef ?? ''}`}
              onPress={handleReflection}
              style={styles.actionRow}
            >
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[styles.reflectionText, { color: j.ink }]}
              >
                {`${data.reflectionQuote} ${data.reflectionRef ?? ''}`}
              </Text>
              <Text style={[styles.chevron, { color: j.quiet }]}>›</Text>
            </Pressable>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 16 },
  pad: { paddingTop: 16 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    minHeight: 44,
  },
  dateText: {
    fontFamily: type.ui,
    fontSize: 15,
    lineHeight: 20,
  },
  body: {
    gap: 16,
  },
  heroSection: {
    gap: 8,
    paddingTop: 4,
    paddingBottom: 8,
  },
  heroTitle: {
    fontFamily: type.display,
    fontSize: 40,
    lineHeight: 46,
  },
  heroSubtitle: {
    fontFamily: type.ui,
    fontSize: 15,
    lineHeight: 20,
  },
  continueButton: {
    marginTop: 12,
    minHeight: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  continueButtonText: {
    fontFamily: type.uiSemiBold,
    fontSize: 17,
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
    marginVertical: 4,
  },
  quartersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  markersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quarterMarker: {
    fontFamily: type.display,
    fontSize: 20,
    lineHeight: 24,
  },
  quartersLabel: {
    fontFamily: type.ui,
    fontSize: 14,
    lineHeight: 20,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    minHeight: 44,
  },
  actionRowText: {
    fontFamily: type.ui,
    fontSize: 16,
    lineHeight: 22,
  },
  reflectionText: {
    fontFamily: type.reading,
    fontSize: 16,
    lineHeight: 22,
    flex: 1,
    marginRight: 8,
  },
  chevron: {
    fontSize: 18,
    lineHeight: 22,
  },
});
