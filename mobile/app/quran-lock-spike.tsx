// "Device checks": a hidden developer tool for the child lock test build (ADR 0027, spike questions).
// The founder runs it on a real child iPhone and reads the log. It is NOT Learner-facing, so the
// English here is deliberately hard-coded and outside the string catalog. It is reachable only when
// the child-lock and spike flags are on, on an iPhone, and is linked from nowhere but the child's Quran Lock screen.
import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { config } from '../src/config';
import { appendLog, clearLog, formatRunLog, readBackgroundRuns, readLog, shieldNowConfig, stopBlockingConfig, wakeInTwoMinutesConfig } from '../src/features/quranLock/child/spike';
import { childShieldCopy } from '../src/features/quranLock/child/appearance';
import { shieldColors } from '../src/features/quranLock/self/useSelfLock';
import { registerQuranLockTask } from '../src/features/quranLock/backgroundTask';
import { router } from '../src/navigation/router';
import { quranSelfLockNative, type SelfLockConfig } from '../src/native/quranSelfLock';
import { useJariya } from '../src/theme/theme';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { Glass } from '../src/ui/Glass';
import { LargeTitle } from '../src/ui/LargeTitle';

const PICKER = { title: 'Choose apps to test', done: 'Done', cancel: 'Cancel' };
const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));
/** Open only in the child-lock test build on an iPhone; anything else goes home. */
const spikeAvailable = () => config.quranLockChildEnabled && config.quranLockSpikeEnabled && Platform.OS === 'ios';

function Button({ title, onPress, quiet }: { title: string; onPress: () => void; quiet?: boolean }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={[styles.button, quiet ? styles.quiet : { backgroundColor: j.buttonFill }]}
    >
      <Text style={[styles.buttonText, { color: quiet ? j.accent : j.buttonInk }]}>{title}</Text>
    </Pressable>
  );
}

function SpikeScreen() {
  const j = useJariya();
  const [log, setLog] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void readLog().then(setLog);
  }, []);

  const add = useCallback(async (line: string) => {
    await appendLog(`${new Date().toISOString()}  ${line}`).catch(() => undefined);
    setLog(await readLog());
  }, []);

  /** Runs one native call and writes its raw result (or error) to the log. */
  const run = useCallback(
    async (label: string, fn: () => Promise<unknown>, after?: () => Promise<unknown>) => {
      try {
        await add(`${label}: ${JSON.stringify(await fn())}`);
      } catch (e) {
        await add(`${label}: ERROR ${String(e)}`);
      }
      if (after) {
        try {
          await add(`  then: ${JSON.stringify(await after())}`);
        } catch (e) {
          await add(`  then: ERROR ${String(e)}`);
        }
      }
    },
    [add],
  );

  const configure = (c: SelfLockConfig) =>
    quranSelfLockNative.configure({ ...c, copy: childShieldCopy(), colors: shieldColors(j), notificationsAllowed: true });
  const status = () => quranSelfLockNative.authorizationStatus();
  const state = () => quranSelfLockNative.state();

  const copyLog = async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded on demand, like the reader's copy button
      const Clipboard = require('expo-clipboard') as { setStringAsync: (text: string) => Promise<boolean> };
      await Clipboard.setStringAsync(log.join('\n'));
      setCopied(true);
    } catch {
      setCopied(false);
      await add('copy log: ERROR clipboard not available');
    }
  };

  const Back = (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.back}>
      <Text style={[styles.buttonText, { color: j.accent }]}>‹ Back</Text>
    </Pressable>
  );

  return (
    <LargeTitle title="Device checks" top={Back}>
      <View style={styles.stack}>
        <Text style={[styles.note, { color: j.soft }]}>
          For testers only. Each button runs one Screen Time call and writes the raw answer, with the time, to the log below.
        </Text>

        <Glass style={styles.card}>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>1 · Apple permission</Text>
          <Button title="Ask permission as child account" onPress={() => void run('requestAuthorization(child)', () => quranSelfLockNative.requestAuthorization('child'), status)} />
          <Button title="Ask permission as adult account" onPress={() => void run('requestAuthorization(individual)', () => quranSelfLockNative.requestAuthorization('individual'), status)} />
          <Button quiet title="Read state" onPress={() => void run('state', async () => ({ status: await status(), state: await state() }))} />
          <Button quiet title="Give permission back" onPress={() => void run('giveBackAuthorization', () => quranSelfLockNative.giveBackAuthorization(), status)} />
        </Glass>

        <Glass style={styles.card}>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>2 · Apps</Text>
          <Button
            title="Open app picker"
            onPress={() =>
              void run('pickApps', async () => {
                const counts = await quranSelfLockNative.pickApps(PICKER);
                if (!counts) return { counts: null, note: 'cancelled or unavailable' };
                const total = counts.apps + counts.categories + counts.websites;
                return { counts, note: total === 0 ? 'EMPTY: nothing listed or nothing chosen' : 'has items' };
              })
            }
          />
          <Button title="Pick Jariya" onPress={() => void run('pickJariya', () => quranSelfLockNative.pickJariya({ ...PICKER, title: 'Choose Jariya' }))} />
        </Glass>

        <Glass style={styles.card}>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>3 · Blocking</Text>
          <Button title="Block my picks now" onPress={() => void run('configure(block now)', () => configure(shieldNowConfig(Date.now())), state)} />
          <Button title="Stop blocking" onPress={() => void run('configure(stop)', () => configure(stopBlockingConfig(Date.now())), state)} />
          <Button
            title="Open for 2 minutes, then block again"
            onPress={() => void run('configure(wake in 2 min)', () => configure(wakeInTwoMinutesConfig(Date.now())), state)}
          />
        </Glass>

        <Glass style={styles.card}>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>4 · Background</Text>
          <Button title="Start background log" onPress={() => void run('registerQuranLockTask', async () => (await registerQuranLockTask(), 'registered'))} />
          <Button quiet title="Show background runs" onPress={() => void run('background runs', async () => formatRunLog(await readBackgroundRuns()))} />
        </Glass>

        <Glass style={styles.card}>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>Log</Text>
          <ScrollView style={styles.log} nestedScrollEnabled>
            <Text selectable accessibilityLabel="Log" style={[styles.mono, { color: j.ink }]}>
              {log.length ? log.join('\n') : 'Nothing yet.'}
            </Text>
          </ScrollView>
          <Button title={copied ? 'Copied' : 'Copy log'} onPress={() => void copyLog()} />
          <Button
            quiet
            title="Clear log"
            onPress={() => {
              setCopied(false);
              void clearLog().then(() => setLog([]));
            }}
          />
        </Glass>
      </View>
    </LargeTitle>
  );
}

export default function QuranLockSpikeRoute() {
  const available = spikeAvailable();
  useEffect(() => {
    if (!available) router.replace('/today');
  }, [available]);
  return available ? <SpikeScreen /> : null;
}

const styles = StyleSheet.create({
  stack: { gap: 14, paddingTop: 4, paddingBottom: 40, paddingHorizontal: 20 },
  card: { padding: 16, gap: 10 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  note: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  mono: { fontFamily: 'Menlo', fontSize: 11, lineHeight: 16 },
  log: { maxHeight: 320 },
  button: { minHeight: 48, borderRadius: 24, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  quiet: { minHeight: 44 },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
