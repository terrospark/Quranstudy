import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  useClearTarget,
  useSaveTarget,
  useTarget,
  type Target,
} from '../../api/hifz';
import { useChapters } from '../../api/queries';
import type { Chapter } from '../../api/types';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Icon } from '../../ui/icons';
import { Segmented } from '../../ui/Segmented';
import { Shimmer } from '../../ui/Shimmer';
import { sheet } from '../reader/sheetStyles';

const surahLabel = (n: number, chapters: Chapter[]) => {
  const name = chapters.find((c) => c.id === n)?.nameSimple;
  return name ? `${n} · ${name}` : `Surah ${n}`;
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
    if (!inRange(input.juz, 1, 30)) return { ok: false, error: 'Choose a juz from 1 to 30' };
    body.juz = input.juz;
  } else {
    const { fromChapter: from, toChapter: to } = input;
    if (from === null || to === null) return { ok: false, error: 'Enter both surahs' };
    if (!inRange(from, 1, 114) || !inRange(to, 1, 114)) {
      return { ok: false, error: 'Choose surahs from 1 to 114' };
    }
    if (from > to) return { ok: false, error: 'The first surah must come before the last' };
    body.from_chapter = from;
    body.to_chapter = to;
  }
  if (input.pace !== null) {
    if (!inRange(input.pace, 1, 50)) {
      return { ok: false, error: 'Pace must be between 1 and 50 ayat a week' };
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

const SCOPES = [
  { value: 'juz', label: 'A juz' },
  { value: 'surahs', label: 'Surahs' },
] as const;

/** Empty is "unset" (null); anything else that is not a whole number stays invalid (NaN). */
const parse = (s: string): number | null => (s.trim() === '' ? null : Number(s.trim()));
const text = (n: number | null) => (n === null ? '' : String(n));

function NumberField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
}) {
  const j = useJariya();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[sheet.label, { color: j.muted }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        keyboardType="number-pad"
        value={value}
        onChangeText={onChange}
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

/** A field that opens an inline, scrollable list of surah names (no extra native picker). */
function SurahPicker({
  label,
  value,
  onChange,
  open,
  onToggle,
}: {
  label: string;
  value: number | null;
  onChange: (n: number) => void;
  open: boolean;
  onToggle: () => void;
}) {
  const j = useJariya();
  const chapters = useChapters();
  const list = chapters.data ?? [];
  const shown = value === null ? null : surahLabel(value, list);

  let options;
  if (open) {
    if (!chapters.data && chapters.error) {
      options = <ErrorCard error={chapters.error} onRetry={() => void chapters.refetch()} />;
    } else if (!chapters.data) {
      options = (
        <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar">
          <Shimmer width="100%" height={160} radius={14} />
        </View>
      );
    } else {
      options = (
        <ScrollView
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          style={{ maxHeight: 280, borderWidth: 1, borderRadius: 14, borderColor: j.outline, backgroundColor: j.surface }}
        >
          {list.map((c) => {
            const checked = c.id === value;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="radio"
                accessibilityLabel={`${c.id} · ${c.nameSimple}`}
                accessibilityState={{ checked }}
                onPress={() => {
                  void haptics.select();
                  onChange(c.id);
                }}
                style={[sheet.row, { paddingHorizontal: 14 }]}
              >
                <Text style={[sheet.rowText, { color: j.ink }]}>{`${c.id} · ${c.nameSimple}`}</Text>
                {checked ? <Icon name="check" color={j.accent} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      );
    }
  }

  return (
    <View style={{ gap: 6 }}>
      <Text style={[sheet.label, { color: j.muted }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown ?? 'not chosen'}`}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={{
          minHeight: 48,
          borderWidth: 1,
          borderRadius: 14,
          paddingHorizontal: 14,
          justifyContent: 'center',
          borderColor: open ? j.accent : j.outline,
          backgroundColor: j.surface,
        }}
      >
        <Text style={{ fontFamily: 'Inter-Regular', fontSize: 16, color: shown ? j.ink : j.muted }}>
          {shown ?? 'Choose a surah'}
        </Text>
      </Pressable>
      {options}
    </View>
  );
}

function Form({ learnerId, current }: { learnerId: string; current: Target | null }) {
  const j = useJariya();
  const save = useSaveTarget(learnerId);
  const clear = useClearTarget(learnerId);
  const [scope, setScope] = useState<TargetInput['scope']>(current?.scope ?? 'juz');
  const [juz, setJuz] = useState(text(current?.juz ?? null));
  const [from, setFrom] = useState<number | null>(current?.fromChapter ?? null);
  const [to, setTo] = useState<number | null>(current?.toChapter ?? null);
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const [pace, setPace] = useState(text(current?.weeklyPace ?? null));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const run = async (work: () => Promise<boolean>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      if (await work()) router.back();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const onSave = () =>
    run(async () => {
      const check = validateTarget({
        scope,
        juz: scope === 'juz' ? parse(juz) : null,
        fromChapter: scope === 'surahs' ? from : null,
        toChapter: scope === 'surahs' ? to : null,
        pace: parse(pace),
      });
      if (!check.ok) {
        setError(check.error);
        void haptics.warn();
        return false;
      }
      setError(null);
      try {
        await save.mutateAsync(toTarget(check.body));
        void haptics.complete();
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not save the target.');
        void haptics.warn();
        return false;
      }
    });

  const onClear = () =>
    run(async () => {
      try {
        await clear.mutateAsync();
        void haptics.select();
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not clear the target.');
        void haptics.warn();
        return false;
      }
    });

  return (
    <ScrollView contentContainerStyle={sheet.body} keyboardShouldPersistTaps="handled">
      <Text style={[sheet.heading, { color: j.ink }]}>Memorization target</Text>
      <Segmented label="Target" options={SCOPES} value={scope} onChange={setScope} />
      {scope === 'juz' ? (
        <NumberField label="Juz (1–30)" value={juz} onChange={setJuz} />
      ) : (
        <>
          <SurahPicker
            label="From surah"
            value={from}
            open={picking === 'from'}
            onToggle={() => setPicking(picking === 'from' ? null : 'from')}
            onChange={(n) => {
              setFrom(n);
              setPicking(null);
            }}
          />
          <SurahPicker
            label="To surah"
            value={to}
            open={picking === 'to'}
            onToggle={() => setPicking(picking === 'to' ? null : 'to')}
            onChange={(n) => {
              setTo(n);
              setPicking(null);
            }}
          />
        </>
      )}
      <NumberField label="New ayat a week (optional)" value={pace} onChange={setPace} hint="Leave empty for no pace" />
      {error && (
        <Text accessibilityRole="alert" style={{ fontFamily: 'Inter-Regular', fontSize: 15, color: j.error }}>
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Save target"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={() => void onSave()}
        style={[sheet.button, { backgroundColor: j.buttonFill, opacity: busy ? 0.6 : 1 }]}
      >
        <Text style={[sheet.buttonText, { color: j.buttonInk }]}>{busy ? 'Saving…' : 'Save target'}</Text>
      </Pressable>
      {current && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear target"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => void onClear()}
          style={[sheet.button, { borderWidth: 1, borderColor: j.outline, opacity: busy ? 0.6 : 1 }]}
        >
          <Text style={[sheet.buttonText, { color: j.ink }]}>Clear target</Text>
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
      <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar" style={{ padding: 24 }}>
        <Shimmer width="100%" height={200} radius={14} />
      </View>
    );
  }
  return <Form learnerId={learnerId} current={target.data.target} />;
}
