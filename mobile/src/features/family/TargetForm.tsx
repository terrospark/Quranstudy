import { router } from 'expo-router';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import {
  useClearTarget,
  useSaveTarget,
  useTarget,
  type Target,
} from '../../api/hifz';
import { useChapters } from '../../api/queries';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { SegmentedControl } from '../../ui/native/SegmentedControl';
import { Shimmer } from '../../ui/Shimmer';
import { sheet } from '../reader/sheetStyles';
import { useTargetDraft, type SurahField } from './targetDraft';
import { useAutoSave } from './useAutoSave';

const surahLabel = (n: number, chapters: Chapter[]) => {
  const name = chapters.find((c) => c.id === n)?.nameSimple;
  return name ? `${n} · ${name}` : copy.surahNumber(n);
};

export interface TargetInput {
  scope: 'juz' | 'surahs';
  juz: number | null;
  fromChapter: number | null;
  toChapter: number | null;
  /** Ayat a week; null = no pace. */
  pace: number | null;
}

/** The body `PUT /hifz/target` accepts (a strict schema, snake_case). */
export interface TargetBody {
  scope: 'juz' | 'surahs';
  juz?: number;
  from_chapter?: number;
  to_chapter?: number;
  weekly_pace?: number;
}

export type TargetCheck = { ok: true; body: TargetBody } | { ok: false; error: string };

const inRange = (n: number | null, lo: number, hi: number): n is number =>
  n !== null && Number.isInteger(n) && n >= lo && n <= hi;

export function validateTarget(input: TargetInput): TargetCheck {
  const body: TargetBody = { scope: input.scope };
  if (input.scope === 'juz') {
    if (!inRange(input.juz, 1, 30)) return { ok: false, error: copy.targetErrJuz };
    body.juz = input.juz;
  } else {
    const { fromChapter: from, toChapter: to } = input;
    if (from === null || to === null) return { ok: false, error: copy.targetErrBoth };
    if (!inRange(from, 1, 114) || !inRange(to, 1, 114)) {
      return { ok: false, error: copy.targetErrRange };
    }
    if (from > to) return { ok: false, error: copy.targetErrOrder };
    body.from_chapter = from;
    body.to_chapter = to;
  }
  if (input.pace !== null) {
    if (!inRange(input.pace, 1, 50)) {
      return { ok: false, error: copy.targetErrPace };
    }
    body.weekly_pace = input.pace;
  }
  return { ok: true, body };
}

const toTarget = (b: TargetBody): Target => ({
  scope: b.scope,
  juz: b.juz ?? null,
  fromChapter: b.from_chapter ?? null,
  toChapter: b.to_chapter ?? null,
  weeklyPace: b.weekly_pace ?? null,
});

const scopes = () =>
  [
    { value: 'juz', label: copy.targetKindJuz },
    { value: 'surahs', label: copy.targetKindSurahs },
  ] as const;

/** Empty is "unset" (null); anything else that is not a whole number stays invalid (NaN). */
const parse = (s: string): number | null => (s.trim() === '' ? null : Number(s.trim()));
const text = (n: number | null) => (n === null ? '' : String(n));

function NumberField({
  label,
  value,
  onChange,
  onDone,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  /** Editing ended (return key or focus left): the value is saved then, not per keystroke. */
  onDone: () => void;
  hint?: string;
}) {
  const j = useJariya();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[sheet.label, { color: j.muted }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        keyboardType="number-pad"
        returnKeyType="done"
        value={value}
        onChangeText={onChange}
        onEndEditing={onDone}
        placeholderTextColor={j.muted}
        style={{
          minHeight: 48,
          borderWidth: 1,
          borderRadius: 14,
          paddingHorizontal: 14,
          fontFamily: 'Inter-Regular',
          fontSize: 16,
          color: j.ink,
          borderColor: j.outline,
          backgroundColor: j.surface,
        }}
      />
      {hint ? <Text style={{ fontFamily: 'Inter-Regular', fontSize: 14, color: j.soft }}>{hint}</Text> : null}
    </View>
  );
}

/** A field showing the chosen surah; tapping it opens the surah picker sheet. */
function SurahButton({ label, value, onOpen }: { label: string; value: number | null; onOpen: () => void }) {
  const j = useJariya();
  const chapters = useChapters();
  const shown = value === null ? null : surahLabel(value, chapters.data ?? []);
  return (
    <View style={{ gap: 6 }}>
      <Text style={[sheet.label, { color: j.muted }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.targetSurahChoice(label, shown ?? copy.targetNotChosen)}
        onPress={onOpen}
        style={{
          minHeight: 48,
          borderWidth: 1,
          borderRadius: 14,
          paddingHorizontal: 14,
          justifyContent: 'center',
          borderColor: j.outline,
          backgroundColor: j.surface,
        }}
      >
        <Text style={{ fontFamily: 'Inter-Regular', fontSize: 16, color: shown ? j.ink : j.muted }}>
          {shown ?? copy.chooseSurah}
        </Text>
      </Pressable>
    </View>
  );
}

/** What the sheet shows; the number fields keep their text so a half-typed value is not lost. */
interface Draft {
  scope: TargetInput['scope'];
  juz: string;
  from: number | null;
  to: number | null;
  pace: string;
}

const check = (d: Draft) =>
  validateTarget({
    scope: d.scope,
    juz: d.scope === 'juz' ? parse(d.juz) : null,
    fromChapter: d.scope === 'surahs' ? d.from : null,
    toChapter: d.scope === 'surahs' ? d.to : null,
    pace: parse(d.pace),
  });

function Form({ learnerId, current }: { learnerId: string; current: Target | null }) {
  const j = useJariya();
  const save = useSaveTarget(learnerId);
  const clear = useClearTarget(learnerId);
  const draft = useAutoSave<Draft>(
    {
      scope: current?.scope ?? 'juz',
      juz: text(current?.juz ?? null),
      from: current?.fromChapter ?? null,
      to: current?.toChapter ?? null,
      pace: text(current?.weeklyPace ?? null),
    },
    async (d) => {
      const c = check(d);
      if (c.ok) await save.mutateAsync(toTarget(c.body));
    },
    copy.targetErrSave,
    {
      // Two drafts that send the same body are the same save.
      keyOf: (d) => {
        const c = check(d);
        return c.ok ? c.body : d;
      },
      // A juz or pace typed but not finished when the sheet closes is saved if valid.
      validate: (d) => check(d).ok,
    },
  );
  const [clearing, setClearing] = useState(false);
  const clearFlight = useRef(false);
  const d = draft.value;

  /**
   * Saves `next` when it is a valid target; otherwise shows it with the reason.
   * `quiet` keeps the reason back for a choice still being made (a new scope, one surah of two).
   */
  const attempt = (next: Draft, quiet: 'all' | 'incomplete' | 'none') => {
    const c = check(next);
    if (c.ok) return draft.commit(next);
    draft.edit(next);
    if (quiet === 'all' || (quiet === 'incomplete' && c.error === copy.targetErrBoth)) return;
    draft.reject(c.error);
  };

  // The surah picker writes its choice to the draft store; take each pick from there.
  const onPick = useRef<(from: number | null, to: number | null) => void>(() => {});
  useLayoutEffect(() => {
    onPick.current = (from, to) => attempt({ ...d, scope: 'surahs', from, to }, 'incomplete');
  });
  useEffect(() => {
    const unsubscribe = useTargetDraft.subscribe((s, prev) => {
      if (s.rev !== prev.rev) onPick.current(s.from, s.to);
    });
    return () => {
      unsubscribe();
      // A picker opened later without this sheet shows no stale check mark.
      useTargetDraft.getState().reset();
    };
  }, []);

  const openPicker = (field: SurahField) => {
    useTargetDraft.getState().open(d.from, d.to);
    router.push({ pathname: '/family/surah-pick', params: { id: learnerId, field } });
  };

  const onClear = async () => {
    if (clearFlight.current) return;
    clearFlight.current = true;
    setClearing(true);
    try {
      await clear.mutateAsync();
      void haptics.select();
      router.back();
    } catch (e) {
      draft.reject(e instanceof Error ? e.message : copy.targetErrClear);
    } finally {
      clearFlight.current = false;
      setClearing(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={sheet.body} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>
        {copy.targetSheetTitle}
      </Text>
      <SegmentedControl
        label={copy.targetLabelTitle}
        options={scopes()}
        value={d.scope}
        onChange={(scope) => attempt({ ...d, scope }, 'all')}
      />
      {d.scope === 'juz' ? (
        <NumberField
          label={copy.targetJuzField}
          value={d.juz}
          onChange={(juz) => draft.edit({ ...d, juz })}
          onDone={() => attempt(d, 'none')}
        />
      ) : (
        <>
          <SurahButton label={copy.targetFromSurah} value={d.from} onOpen={() => openPicker('from')} />
          <SurahButton label={copy.targetToSurah} value={d.to} onOpen={() => openPicker('to')} />
        </>
      )}
      <NumberField
        label={copy.targetPace}
        value={d.pace}
        onChange={(pace) => draft.edit({ ...d, pace })}
        onDone={() => attempt(d, 'none')}
        hint={copy.targetPaceHint}
      />
      {draft.error && (
        <Text accessibilityRole="alert" style={{ fontFamily: 'Inter-Regular', fontSize: 15, color: j.error }}>
          {draft.error}
        </Text>
      )}
      <Text style={{ fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, color: j.soft }}>
        {copy.savesAsYouGo}
      </Text>
      {current && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.clearTarget}
          accessibilityState={{ disabled: clearing }}
          disabled={clearing}
          onPress={() => void onClear()}
          style={[sheet.button, { borderWidth: 1, borderColor: j.outline }]}
        >
          <Text style={[sheet.buttonText, { color: clearing ? j.muted : j.ink }]}>{copy.clearTarget}</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

/** The target sheet: waits for the current target so the fields start from it. */
export function TargetForm({ learnerId }: { learnerId: string }) {
  const target = useTarget(learnerId);
  if (!target.data && target.error) {
    return (
      <View style={{ paddingTop: 24 }}>
        <ErrorCard error={target.error} onRetry={() => void target.refetch()} />
      </View>
    );
  }
  if (!target.data) {
    return (
      <View accessible accessibilityLabel={copy.grammarLoading} accessibilityRole="progressbar" style={{ padding: 24 }}>
        <Shimmer width="100%" height={200} radius={14} />
      </View>
    );
  }
  return <Form learnerId={learnerId} current={target.data.target} />;
}
