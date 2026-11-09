import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  useRemoveLearner,
  useSetWird,
  useUpdateLearner,
  useWirdHistory,
  type Goal,
  type Level,
  type LearnerChanges,
  type WirdInput,
} from '../../src/api/family';
import { targetLabel, useTarget } from '../../src/api/hifz';
import { useActiveLearnerId, useChapters, useMe, useWird } from '../../src/api/queries';
import { usePlayer } from '../../src/audio/player';
import { GoalControl } from '../../src/features/family/GoalControl';
import { HistoryDots } from '../../src/features/family/HistoryDots';
import { PathStepper } from '../../src/features/family/PathStepper';
import { RemoveChild } from '../../src/features/family/RemoveChild';
import { WirdControl } from '../../src/features/family/WirdControl';
import { haptics } from '../../src/haptics';
import { useLearner } from '../../src/state/learner';
import { useJariya } from '../../src/theme/theme';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { Glass } from '../../src/ui/Glass';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { Shimmer } from '../../src/ui/Shimmer';

type Section = 'name' | 'level' | 'goal' | 'wird' | 'remove';
type Errors = Partial<Record<Section, string>>;

const leave = () => (router.canGoBack() ? router.back() : router.replace('/family'));

function Card({ title, children }: { title?: string; children: ReactNode }) {
  const j = useJariya();
  return (
    <View style={styles.pad}>
      <Glass style={styles.card}>
        {title && <Text style={[styles.cardTitle, { color: j.ink }]}>{title}</Text>}
        {children}
      </Glass>
    </View>
  );
}

const Loading = ({ height }: { height: number }) => (
  <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar">
    <Shimmer width="100%" height={height} radius={14} />
  </View>
);

export default function ChildPage() {
  const j = useJariya();
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const activeId = useActiveLearnerId();
  const setLearner = useLearner((s) => s.setLearner);
  const chapters = useChapters();
  const learner = me.data?.learners.find((l) => l.id === id);
  // A foreign or removed id must not fetch (the server would only answer 404s).
  const knownId = learner ? learner.id : null;
  const wird = useWird(knownId);
  const history = useWirdHistory(knownId, 14);
  const target = useTarget(knownId);
  const update = useUpdateLearner(id ?? null);
  const setWird = useSetWird(id ?? null);
  const remove = useRemoveLearner(id ?? null);

  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState<Section | null>(null);
  const [editing, setEditing] = useState(false);
  const [nickname, setNickname] = useState('');
  // State updates are async, so two taps in one frame would both pass a `busy` check.
  const inFlight = useRef(false);

  /** Runs one mutation at a time; a failure shows its message next to the control that caused it. */
  const run = async (section: Section, work: () => Promise<unknown>, fallback: string): Promise<boolean> => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(section);
    setErrors((e) => ({ ...e, [section]: undefined }));
    try {
      await work();
      void haptics.select();
      return true;
    } catch (e) {
      setErrors((prev) => ({ ...prev, [section]: e instanceof Error ? e.message : fallback }));
      void haptics.warn();
      return false;
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  if (!me.data && me.error) {
    return (
      <LargeTitle title="Profile" tabBarScroll={false}>
        <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
      </LargeTitle>
    );
  }
  if (!me.data) {
    return (
      <LargeTitle title="Profile" tabBarScroll={false}>
        <View style={styles.pad}>
          <Loading height={240} />
        </View>
      </LargeTitle>
    );
  }
  if (!learner || !id) {
    return (
      <LargeTitle title="Profile not found" tabBarScroll={false}>
        <View style={[styles.pad, { gap: 14 }]}>
          <Text style={[styles.body, { color: j.soft }]}>This profile is no longer on your account.</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={leave}
            style={[styles.button, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.buttonText, { color: j.buttonInk }]}>Back</Text>
          </Pressable>
        </View>
      </LargeTitle>
    );
  }

  const own = learner.kind === 'self';
  const name = learner.displayName;

  const patch = (section: Section, changes: LearnerChanges) =>
    run(section, () => update.mutateAsync(changes), 'Could not save the change.');

  const saveName = async () => {
    const next = nickname.trim();
    if (next.length < 1 || next.length > 30) {
      setErrors((e) => ({ ...e, name: 'Please enter a nickname (1–30 characters)' }));
      return;
    }
    if (next === name || (await patch('name', { nickname: next }))) setEditing(false);
  };

  const removeChild = async () => {
    const ok = await run('remove', () => remove.mutateAsync(), 'Could not remove the profile.');
    if (!ok) return;
    if (id === activeId) {
      const adult = me.data?.learners.find((l) => l.kind === 'self' && l.id !== id);
      // Playback must not cross profiles.
      usePlayer.getState().stop();
      setLearner(adult?.id ?? null);
    }
    leave();
  };

  const t = target.data?.target;
  const p = target.data?.progress;
  const streak = wird.data?.streak;

  return (
    <LargeTitle
      title={name}
      tabBarScroll={false}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={editing ? 'Cancel edit' : 'Edit'}
          onPress={() => {
            setNickname(name);
            setErrors((e) => ({ ...e, name: undefined }));
            setEditing((v) => !v);
          }}
          style={styles.headerButton}
        >
          <Text style={[styles.headerText, { color: j.accent }]}>{editing ? 'Cancel' : 'Edit'}</Text>
        </Pressable>
      }
    >
      <View style={styles.stack}>
        <View style={styles.pad}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.back}>
            <Text style={[styles.headerText, { color: j.accent }]}>‹ Back</Text>
          </Pressable>
        </View>

        {editing && (
          <Card title="Edit profile">
            <TextInput
              accessibilityLabel="Nickname"
              maxLength={30}
              value={nickname}
              onChangeText={setNickname}
              placeholderTextColor={j.muted}
              style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
            />
            {errors.name && (
              <Text accessibilityRole="alert" style={[styles.error, { color: j.error }]}>
                {errors.name}
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save nickname"
              accessibilityState={{ disabled: busy === 'name' }}
              disabled={busy === 'name'}
              onPress={() => void saveName()}
              style={[styles.button, { backgroundColor: j.buttonFill, opacity: busy === 'name' ? 0.6 : 1 }]}
            >
              <Text style={[styles.buttonText, { color: j.buttonInk }]}>Save</Text>
            </Pressable>
          </Card>
        )}

        <Card>
          <PathStepper
            name={name}
            level={learner.level}
            disabled={busy === 'level'}
            error={errors.level}
            onMove={(level: Level) => void patch('level', { level })}
          />
        </Card>

        <Card>
          <GoalControl goal={learner.goal} error={errors.goal} onChange={(goal: Goal) => void patch('goal', { goal })} />
        </Card>

        <Card>
          {wird.data ? (
            <WirdControl
              key={id}
              current={wird.data.settings}
              busy={busy === 'wird'}
              error={errors.wird}
              onSave={(w: WirdInput) => void run('wird', () => setWird.mutateAsync(w), 'Could not save the wird.')}
            />
          ) : wird.error ? (
            <ErrorCard error={wird.error} onRetry={() => void wird.refetch()} />
          ) : (
            <Loading height={140} />
          )}
        </Card>

        <Card title="Memorization target">
          {target.data ? (
            <>
              <Text style={[styles.body, { color: j.ink }]}>
                {t && p
                  ? `${targetLabel(t, chapters.data ?? [])} · ${p.memorized} / ${p.total} ayat`
                  : t
                    ? targetLabel(t, chapters.data ?? [])
                    : 'Not set'}
              </Text>
              {t?.weeklyPace != null && (
                <Text style={[styles.note, { color: j.soft }]}>{`${t.weeklyPace} new ayat a week`}</Text>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t ? 'Change target' : 'Set a target'}
                onPress={() => router.push({ pathname: '/family/target', params: { id } })}
                style={[styles.button, { backgroundColor: j.buttonFill }]}
              >
                <Text style={[styles.buttonText, { color: j.buttonInk }]}>{t ? 'Change target' : 'Set a target'}</Text>
              </Pressable>
            </>
          ) : target.error ? (
            <ErrorCard error={target.error} onRetry={() => void target.refetch()} />
          ) : (
            <Loading height={90} />
          )}
        </Card>

        <Card title="Progress">
          {history.data ? (
            <HistoryDots days={history.data} current={streak?.current ?? null} longest={streak?.longest ?? null} />
          ) : history.error ? (
            <ErrorCard error={history.error} onRetry={() => void history.refetch()} />
          ) : (
            <Loading height={60} />
          )}
        </Card>

        {!own && (
          <Card>
            <RemoveChild name={name} busy={busy === 'remove'} error={errors.remove} onRemove={() => void removeChild()} />
          </Card>
        )}
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14, paddingTop: 4, paddingBottom: 40 },
  pad: { paddingHorizontal: 20 },
  card: { padding: 18, gap: 12 },
  cardTitle: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  body: { fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 22 },
  note: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  error: { fontFamily: 'Inter-Regular', fontSize: 14 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontFamily: 'Inter-Regular',
    fontSize: 16,
  },
  button: {
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  headerButton: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  headerText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
});
