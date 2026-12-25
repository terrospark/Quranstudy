import '../src/i18n/polyfills';
import '../src/ui/flashListInitialScrollFix';
import { markStartup } from '../src/ui/startupTiming';
import { focusManager } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { queryClient } from '../src/api/queryClient';
import { startDownloads } from '../src/audio/downloads/queue';
import { startQuranDownload } from '../src/quran/download';
import { dropPastDays, persistOptions } from '../src/api/persistCache';
import { batchTodayOnReturn, useWarmToday } from '../src/api/warmToday';
import { useQuranLockSync } from '../src/features/quranLock/useQuranLockSync';
import { useChildLockSync } from '../src/features/quranLock/child/useChildLockSync';
import { useSelfLockSync } from '../src/features/quranLock/self/useSelfLockSync';
import { useOutboxDrain } from '../src/sync/useOutboxDrain';
import { usePersonalScope } from '../src/state/usePersonalScope';
import { introShown, markIntroShown } from '../src/state/intro';
import { useIsChildDevice } from '../src/state/childDevice';
import { useSession } from '../src/state/session';
import { JeemIntro } from '../src/ui/brand/JeemIntro';
import { useRestoreSettled } from '../src/api/useRestoreSettled';
import { ThemeStatusBar, useJariya } from '../src/theme/theme';
import { useAppearanceSync } from '../src/theme/appearanceSync';
import { useSettleTapsOnNavigation } from '../src/navigation/router';
import { useChildRouteGuard } from '../src/navigation/useChildRouteGuard';
import { useLanguageCode } from '../src/i18n/store';
import { useStartupDirection } from '../src/i18n/direction';
import { HoldForFonts, useAppFonts } from '../src/platform/AppFonts';
import { WebColumn, useDocumentLanguage } from '../src/platform/WebColumn';
import { sheetPresentation } from '../src/ui/sheetPresentation';
import { ActionMenuHost } from '../src/ui/ActionMenu';
import { usePrayerNotificationSync } from '../src/features/prayer/usePrayerNotificationSync';
import { useReminderSync, useReminderTaps } from '../src/features/reminders/useReminderSync';
import { useAyahOfDaySync } from '../src/features/reminders/useAyahOfDaySync';
import { useAdhkarOfDaySync } from '../src/features/adhkar/useAdhkarOfDaySync';
import { usePrefetchAdhkarQuran } from '../src/features/adhkar/prefetchQuran';
import { DevLookCycler } from '../src/dev/LookCycler';
import { addReciteBenchmarkMenuItem } from '../src/native/jariyaRecite';
import { useContentDimensions } from '../src/ui/primitives/contentWidth';
import { GlossyCards } from '../src/ui/primitives/finish';
import { StatusBarScreen, stackStatusBar } from '../src/ui/ScreenStatusBar';

// Dev builds only: "Recite: time the model" in the dev menu.
addReciteBenchmarkMenuItem();

const restored = () => {
  markStartup('saved answers restored');
  dropPastDays(queryClient);
};

function useAppStateFocus() {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      // Ask for Today's data in one batch first, so the refreshes the focus sets off share it.
      if (s === 'active') batchTodayOnReturn(queryClient);
      focusManager.setFocused(s === 'active');
    });
    return () => sub.remove();
  }, []);
}

/**
 * Reading, listening and browsing are open to guests. Only the account screens (Family, Practice,
 * the daily session, profile) sit behind the session guard, so signing out drops them from the
 * history and leaves the person on the tabs as a guest.
 */
/** `fontsReady`: screens wait for the fonts, so text never redraws in another face; the work behind them does not. */
/** Window width from which the tafsir opens full screen (every iPad, not phones). */
const TAFSIR_FULL_FROM = 740;

function Gate({ fontsReady }: { fontsReady: boolean }) {
  const j = useJariya();
  // On an iPad the tafsir fills the screen, so the ayah list can sit beside the commentary.
  const tabletWide = useContentDimensions().width >= TAFSIR_FULL_FROM;
  const sheet = sheetPresentation(j);
  const { session, loading } = useSession();
  // A child's phone has no account settings, family, sign-up or practice set-up.
  const isChild = useIsChildDevice();
  // Drain durably-queued offline writes when the app resumes. No UI badge yet —
  // the count is available here if one is wanted later.
  useOutboxDrain(!!session);
  usePersonalScope(!!session, loading);
  // Today's data for the learner shown last time, asked for alongside /v1/me.
  useWarmToday(!!session);
  // A child's phone never opens sign-in, join, welcome, set-up or the self-lock, whatever link asks.
  useChildRouteGuard();
  // On a child's phone, keep the Quran Lock config in step with the server.
  useQuranLockSync();
  // On a child's iPhone, the same for the lock its Parent set up there.
  useChildLockSync();
  // On an iPhone with the self-lock on, open the apps once the owner's Daily Portion is read.
  useSelfLockSync();
  // Daily Portion and Review reminders. Here, not beside the prayer sync, because they read queries and
  // that sync sits above the QueryClientProvider. A tap that launched the app waits for the navigator.
  useReminderSync();
  useAyahOfDaySync();
  useAdhkarOfDaySync();
  // The daily adhkar's Quran passages, so morning, evening and sleep adhkar open offline.
  usePrefetchAdhkarQuran(!!session);
  const languageReady = useStartupDirection();
  // Held until the saved answers are read back too, so Today first draws complete (see useRestoreSettled).
  const answersRead = useRestoreSettled();
  // Only once the Stack below is drawn: a tap routed before that is lost.
  useReminderTaps(!loading && languageReady && fontsReady && answersRead);
  // Every screen re-reads `copy` when the Interface Language changes: the Stack remounts.
  const language = useLanguageCode();
  useDocumentLanguage(language);
  if (loading || !languageReady || !fontsReady || !answersRead) return <View style={{ flex: 1, backgroundColor: j.bg }} />;
  return (
    <View style={{ flex: 1, backgroundColor: j.bg }}>
      <WebColumn>
      <Stack
        key={language}
        screenLayout={({ route, navigation, children }) => (
          <StatusBarScreen navigation={navigation}>
            <HoldForFonts name={route.name} print={(route.params as { print?: string } | undefined)?.print}>{children}</HoldForFonts>
          </StatusBarScreen>
        )}
        screenOptions={{
          headerShown: false,
          presentation: 'card',
          animation: 'default',
          contentStyle: { backgroundColor: j.bg },
          ...stackStatusBar(j.dark),
        }}
      >
        {/* Guests read, listen and browse: these screens never need an account. */}
        <Stack.Screen name="index" />
        <Stack.Screen name="language" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="welcome" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="(tabs)" />
        <Stack.Protected guard={!isChild}>
          <Stack.Screen name="settings" />
          <Stack.Screen name="prayer-settings" />
          <Stack.Screen name="customize" />
        </Stack.Protected>
        <Stack.Screen name="child-join" options={{ presentation: 'modal' }} />
        <Stack.Screen name="child-menu" options={{ ...sheet, sheetAllowedDetents: [0.5, 1] }} />
        <Stack.Screen name="quran-lock" />
        <Stack.Screen name="quran-lock-spike" />
        <Stack.Screen name="sign-in" options={{ presentation: 'modal' }} />
        <Stack.Screen name="setup" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="account/privacy" />
        <Stack.Screen name="account/about" />
        <Stack.Screen name="account/whats-new" />
        {/* Swipe-back is set by the screen itself: on, except in the Mushaf, where it fights the page turns. */}
        <Stack.Screen name="reader/[chapter]" options={{ gestureEnabled: false }} />
        <Stack.Screen name="reader/word" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
        <Stack.Screen name="reader/ayah" options={{ ...sheet, sheetAllowedDetents: [0.85, 1] }} />
        <Stack.Screen name="reader/ayah-words" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
        <Stack.Screen name="reader/settings" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
        <Stack.Screen name="reader/listen" options={{ presentation: 'modal' }} />
        <Stack.Screen name="reader/playback" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
        <Stack.Screen name="reader/reciter" options={sheet} />
        <Stack.Screen name="reader/info" options={sheet} />
        <Stack.Screen name="reader/map" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
        <Stack.Screen
          name="reader/tafsir"
          options={tabletWide
            ? { presentation: 'fullScreenModal', contentStyle: { backgroundColor: j.card } }
            : { ...sheet, sheetAllowedDetents: [0.75, 1] }}
        />
        <Stack.Screen name="reader/tajweed" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
        <Stack.Screen name="mushaf-style" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
        <Stack.Screen name="offline-mushaf" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
        <Stack.Screen name="prayer/qibla" />
            <Stack.Screen name="prayer/mosques" />
        <Stack.Screen name="root/[letters]" />
        {/* Ḥiṣn al-Muslim's book of chapters; guests can read it too. */}
        <Stack.Screen name="adhkar/index" />
        {/* A chapter of it, one dhikr to a page with its counter. */}
        <Stack.Screen name="adhkar/[id]" />
        {/* Guests can try Lesson 1 before signing up. */}
        <Stack.Screen name="practice/lesson" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        {/* The Arabic Ladder is open to guests; their steps are kept on this phone (ADR 0029). */}
        <Stack.Screen name="practice/grammar" />
        <Stack.Screen name="practice/grammar-chapter" />
        <Stack.Screen name="practice/grammar-steady" />
        <Stack.Screen name="practice/grammar-placement" />
        <Stack.Protected guard={!!session}>
          {/* Dev-only QHVLE algorithm test harness — never reachable in a release build. */}
          {__DEV__ ? <Stack.Screen name="algorithm-lab" /> : null}
        </Stack.Protected>
        {/* Account and family screens: never on a child's phone. */}
        <Stack.Protected guard={!!session && !isChild}>
          <Stack.Screen name="account/profile" />
          <Stack.Screen name="family/index" />
          <Stack.Screen name="family/add" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
          <Stack.Screen name="family/target" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
          <Stack.Screen name="family/surah-pick" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
          <Stack.Screen name="family/goal" options={sheet} />
          <Stack.Screen name="family/daily-goal" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
          {/* "Your Daily Portion": the same page as family/daily-goal. */}
          <Stack.Screen name="portion/index" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
          <Stack.Screen name="family/name" options={sheet} />
          <Stack.Screen name="family/remove" options={sheet} />
          <Stack.Screen name="family/[id]" />
          <Stack.Screen name="family/devices" />
          <Stack.Screen name="family/quran-lock" />
        </Stack.Protected>
        <Stack.Protected guard={!!session}>
          {/* Today's chooser when the day can be finished by reading or by memorizing; a child's phone has it too. */}
          <Stack.Screen name="portion/today" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
          <Stack.Screen name="words/study" />
          {/* The guided daily session's steps (reading and reviewing use their own screens). */}
          <Stack.Screen name="session/root" />
          <Stack.Screen name="session/reflect" />
          <Stack.Screen name="session/summary" />
          <Stack.Screen name="hifz" />
          <Stack.Screen name="memorize/index" />
          <Stack.Screen name="memorize/surah/[id]" />
          <Stack.Screen name="memorize/plan" />
          <Stack.Screen name="memorize/target" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
          <Stack.Screen name="memorize/reciter" options={sheet} />
          {/* The X leaves; a swipe-down would drop a session in progress. */}
          <Stack.Screen name="memorize/method" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          {/* No swipe-down: closing mid-session asks first. */}
          <Stack.Screen name="review" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          {/* The X leaves; a swipe-down would drop a test in progress. */}
          <Stack.Screen name="hifz-test" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="recite" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="recite-surah" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
          {/* A vocabulary quiz; the in-quiz Close button leaves (spec §6.5). */}
          <Stack.Screen name="practice/quiz" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="learn-path" />
          <Stack.Screen name="practice/vocabulary" />
          <Stack.Screen name="practice/surah" />
          <Stack.Screen name="practice/length" options={{ ...sheet, sheetAllowedDetents: [0.4, 1] }} />
          <Stack.Screen name="practice/words" />
          <Stack.Screen name="practice/word-path" />
          <Stack.Screen name="practice/word" options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }} />
          {/* Opens once a day when the goal is met; no swipe-down, the buttons close it. */}
          <Stack.Screen name="done" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        </Stack.Protected>
      </Stack>
      </WebColumn>
      <ActionMenuHost />
    </View>
  );
}

export default function RootLayout() {
  const appFonts = useAppFonts();
  // A screen that is slow to draw does not let the taps queued behind it open it again.
  useSettleTapsOnNavigation();
  useAppStateFocus();
  useAppearanceSync();
  usePrayerNotificationSync();
  // Cold start only: the in-memory flag outlives a remount of the root.
  const [introDone, setIntroDone] = useState(introShown);
  const finishIntro = useCallback(() => {
    markIntroShown();
    setIntroDone(true);
  }, []);
  const fontsReady = appFonts.all;
  useEffect(() => {
    if (!fontsReady) return;
    markStartup('fonts loaded');
    // After the first screen is drawable: reads what reciters are on the phone and resumes downloads.
    startDownloads();
    startQuranDownload();
  }, [fontsReady]);
  // Not waiting for the fonts here: the sign-in check, the saved answers and Today's request start at
  // once, alongside them. Gate holds the screens back until the fonts are in; the intro draws no text.
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* The tabs' last answers are saved on the phone, so a cold start shows them at once. */}
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions} onSuccess={restored}>
        {/* Development only: a three-finger tap draws the app in each theme. Does nothing in a release. */}
        <DevLookCycler>
          <ThemeStatusBar />
          <GlossyCards mild>
            <Gate fontsReady={appFonts.first} />
          </GlossyCards>
          {!introDone && <JeemIntro onDone={finishIntro} />}
        </DevLookCycler>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}
