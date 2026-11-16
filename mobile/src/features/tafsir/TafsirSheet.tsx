import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import * as Speech from 'expo-speech';
import { useChapters } from '../../api/queries';
import { coversLabel, useTafsir, type TafsirLanguage, type TafsirLevel } from '../../api/tafsir';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useTafsirReading, TAFSIR_READING_STYLES, type TafsirReadingStyle } from '../../state/tafsirReading';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { ErrorCard } from '../../ui/ErrorCard';
import { Icon, type IconName } from '../../ui/icons';
import { SegmentedControl } from '../../ui/native/SegmentedControl';
import { Shimmer } from '../../ui/Shimmer';
import { sheet } from '../reader/sheetStyles';
import { nextAyah, prevAyah } from './step';
import { READING_STYLE_COPY, TafsirText } from './TafsirText';
import { blocksText, chunkTafsirBlocks, readingTime, tafsirBlocks } from './tafsirBlocks';

const LEVELS = [
  { value: 'simple', label: copy.tafsirSimple },
  { value: 'moderate', label: copy.tafsirModerate },
  { value: 'detailed', label: copy.tafsirDetailed },
] as const;
const LANGUAGES: readonly { value: TafsirLanguage; label: string }[] = [
  { value: 'en', label: copy.tafsirLanguageEnglish },
  { value: 'ar', label: copy.tafsirLanguageArabic },
  { value: 'ur', label: copy.tafsirLanguageUrdu },
];

function StepButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: (() => void) | null }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress ?? undefined}
      hitSlop={4}
      style={[styles.step, !onPress && styles.disabled]}
    >
      <Icon name={icon} size={22} color={j.soft} />
    </Pressable>
  );
}

/** The tafsir of one ayah (or the group of ayahs it is explained with), at three depths. */
export function TafsirSheet({ verseKey, level: initialLevel }: { verseKey: string; level: TafsirLevel }) {
  const j = useJariya();
  const [key, setKey] = useState(verseKey);
  const [level, setLevel] = useState<TafsirLevel>(initialLevel);
  const [showInfo, setShowInfo] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [chunkCount, setChunkCount] = useState(1);
  const [progress, setProgress] = useState(0);
  const [speechStatus, setSpeechStatus] = useState<'idle' | 'speaking' | 'paused'>('idle');
  const [highlightedBlock, setHighlightedBlock] = useState<number | null>(null);
  const reading = useTafsirReading();
  const recitationPlaying = usePlayer((state) => state.playing);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const blockPositions = useRef(new Map<number, number>());
  const readingAreaTop = useRef(0);
  const speechSession = useRef(0);
  const speechQueue = useRef<{ text: string; blockIndex: number }[]>([]);
  const speechIndex = useRef(0);
  const { data, isLoading, error, refetch } = useTafsir(level, key, true, reading.language);
  const chapters = useChapters().data;
  const versesIn = useCallback((c: number) => chapters?.find((ch) => ch.id === c)?.versesCount, [chapters]);

  const covers = data?.covers ?? [key];
  const range = coversLabel(covers);
  const blocks = useMemo(() => (data?.html ? tafsirBlocks(data.html) : []), [data?.html]);
  const chunks = useMemo(
    () => (level === 'simple' ? (blocks.length ? [blocks] : []) : chunkTafsirBlocks(blocks)),
    [blocks, level],
  );
  const visibleBlocks = chunks.slice(0, chunkCount).flat();
  const readingMinutes = useMemo(() => readingTime(blocksText(blocks)), [blocks]);

  const stopSpeech = useCallback(() => {
    speechSession.current += 1;
    speechQueue.current = [];
    speechIndex.current = 0;
    Speech.stop();
    setSpeechStatus('idle');
    setHighlightedBlock(null);
  }, []);

  const speakNext = useRef<() => void>(() => undefined);
  speakNext.current = () => {
    if (speechIndex.current >= speechQueue.current.length) {
      setSpeechStatus('idle');
      setHighlightedBlock(null);
      return;
    }
    const session = speechSession.current;
    const paragraph = speechQueue.current[speechIndex.current]!;
    setHighlightedBlock(paragraph.blockIndex);
    // Open any "Continue reading" sections the speech has reached, so the highlight is on screen.
    let shown = 0;
    let needed = 0;
    for (const chunk of chunks) {
      needed += 1;
      shown += chunk.length;
      if (paragraph.blockIndex < shown) break;
    }
    setChunkCount((count) => Math.max(count, needed));
    const y = readingAreaTop.current + (blockPositions.current.get(paragraph.blockIndex) ?? paragraph.blockIndex * 80);
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 72), animated: true });
    Speech.speak(paragraph.text, {
      ...(reading.language === 'en' ? {} : { language: reading.language }),
      onDone: () => {
        if (session !== speechSession.current) return;
        speechIndex.current += 1;
        speakNext.current();
      },
      onError: () => {
        if (session === speechSession.current) stopSpeech();
      },
    });
  };

  useEffect(() => {
    if (recitationPlaying && speechStatus !== 'idle') stopSpeech();
  }, [recitationPlaying, speechStatus, stopSpeech]);

  useEffect(() => {
    return () => stopSpeech();
  }, [key, level, reading.language, stopSpeech]);

  useEffect(() => {
    setChunkCount(1);
    setProgress(0);
  }, [key, level, data?.html]);

  const go = (to: string | null) =>
    to
      ? () => {
          void haptics.select();
          setKey(to);
        }
      : null;

  const listen = () => {
    if (speechStatus === 'speaking') {
      void Speech.pause();
      setSpeechStatus('paused');
      return;
    }
    if (speechStatus === 'paused') {
      void Speech.resume();
      setSpeechStatus('speaking');
      return;
    }
    if (recitationPlaying) usePlayer.getState().pause();
    const queue = blocks
      .map((block, blockIndex) => ({
        text: reading.language === 'en'
          ? block.kind === 'p' && !block.rtl ? block.runs.filter((run) => !run.arabic).map((run) => run.text).join('').trim() : ''
          : block.runs.map((run) => run.text).join('').trim(),
        blockIndex,
      }))
      .filter((item) => item.text.length > 0);
    if (!queue.length) return;
    speechSession.current += 1;
    speechQueue.current = queue;
    speechIndex.current = 0;
    setSpeechStatus('speaking');
    speakNext.current();
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const max = contentSize.height - layoutMeasurement.height;
    setProgress(max > 0 ? Math.min(1, Math.max(0, contentOffset.y / max)) : 0);
  };

  return (
    <ScrollView
      ref={scrollRef}
      onScroll={onScroll}
      scrollEventThrottle={32}
      contentContainerStyle={[sheet.body, { backgroundColor: readingBackground(reading.style, j.sheet) }]}
    >
      <View style={[styles.progressTrack, { backgroundColor: j.outline }]}>
        <View testID="tafsir-progress" style={[styles.progressFill, { width: `${progress * 100}%`, backgroundColor: j.gold }]} />
      </View>
      <View style={styles.titleRow}>
        <StepButton icon="back" label={copy.tafsirPrev} onPress={go(prevAyah(covers, versesIn))} />
        <Text accessibilityRole="header" style={[sheet.heading, styles.title, { color: j.ink }]}>
          {copy.tafsir}
        </Text>
        <StepButton icon="info" label={copy.tafsirLevel} onPress={() => setShowInfo((shown) => !shown)} />
        <StepButton icon="chevron" label={copy.tafsirNext} onPress={go(nextAyah(covers, versesIn))} />
      </View>
      <View style={styles.actionRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.tafsirReadingControls}
          accessibilityState={{ expanded: showControls }}
          onPress={() => setShowControls((shown) => !shown)}
          style={[styles.actionButton, { borderColor: j.outline }]}
        >
          <Text style={[styles.actionText, { color: j.ink }]}>Aa</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={speechStatus === 'speaking' ? copy.tafsirPauseListening : speechStatus === 'paused' ? copy.tafsirResumeListening : copy.tafsirListen}
          onPress={listen}
          style={[styles.listenButton, { backgroundColor: j.goldFaint }]}
        >
          <Icon name={speechStatus === 'speaking' ? 'pause' : 'play'} size={18} color={j.goldText} />
          <Text style={[styles.actionText, { color: j.goldText }]}>
            {speechStatus === 'speaking' ? copy.pause : speechStatus === 'paused' ? copy.play : copy.tafsirListen}
          </Text>
        </Pressable>
        {speechStatus !== 'idle' && (
          <Pressable accessibilityRole="button" accessibilityLabel={copy.tafsirStopListening} onPress={stopSpeech} style={styles.actionButton}>
            <Text style={[styles.actionText, { color: j.ink }]}>■</Text>
          </Pressable>
        )}
      </View>
      {showControls && (
        <View style={[styles.controls, { borderColor: j.outline, backgroundColor: j.sheet }]}>
          <View style={styles.sizeRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.tafsirDecreaseTextSize}
              accessibilityState={{ disabled: reading.size <= 0.85 }}
              disabled={reading.size <= 0.85}
              onPress={() => reading.setSize(Math.max(0.85, Math.round((reading.size - 0.1) * 100) / 100))}
              style={styles.sizeButton}
            >
              <Text style={[styles.sizeButtonText, { color: j.ink }]}>A−</Text>
            </Pressable>
            <Text accessibilityRole="text" style={[styles.sizeValue, { color: j.soft }]}>{copy.tafsirTextSize(Math.round(reading.size * 100))}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.tafsirIncreaseTextSize}
              accessibilityState={{ disabled: reading.size >= 1.6 }}
              disabled={reading.size >= 1.6}
              onPress={() => reading.setSize(Math.min(1.6, Math.round((reading.size + 0.1) * 100) / 100))}
              style={styles.sizeButton}
            >
              <Text style={[styles.sizeButtonText, { color: j.ink }]}>A+</Text>
            </Pressable>
          </View>
          <View accessibilityRole="radiogroup" accessibilityLabel={copy.tafsirReadingControls} style={styles.swatches}>
            {TAFSIR_READING_STYLES.map((style) => (
              <Pressable
                key={style}
                accessibilityRole="radio"
                accessibilityLabel={READING_STYLE_COPY[style]}
                accessibilityState={{ selected: reading.style === style }}
                onPress={() => reading.setStyle(style)}
                style={[
                  styles.swatch,
                  { backgroundColor: swatchBackground(style), borderColor: reading.style === style ? j.goldText : j.outline },
                ]}
              >
                <Text style={[styles.swatchAa, { color: swatchText(style), fontFamily: style === 'easy' || style === 'highContrast' || style === 'night' ? font.uiMedium : font.reading }]}>Aa</Text>
              </Pressable>
            ))}
          </View>
          <SegmentedControl
            label={copy.tafsirLanguage}
            options={LANGUAGES}
            value={reading.language}
            onChange={reading.setLanguage}
          />
          {reading.language === 'en' && (
            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: j.ink }]}>{copy.tafsirArabicQuotes}</Text>
              <Switch
                accessibilityRole="switch"
                accessibilityLabel={copy.tafsirArabicQuotes}
                value={reading.showArabic}
                onValueChange={reading.setShowArabic}
              />
            </View>
          )}
        </View>
      )}
      {showInfo && <Text style={[styles.info, { color: j.soft }]}>{copy.tafsirInfo}</Text>}
      <SegmentedControl label={copy.tafsirLevel} hideLabel options={LEVELS} value={level} onChange={setLevel} />
      <View style={styles.meta}>
        <Text style={[styles.source, { color: j.muted }]}>{data?.source ?? ' '}</Text>
        <Text style={[styles.ref, { color: j.goldText }]}>
          {range.plural ? copy.tafsirAyahs(range.text) : copy.tafsirAyah(range.text)}
        </Text>
        {data?.html ? <Text style={[styles.readingTime, { color: j.muted }]}>{copy.tafsirMinutesRead(readingMinutes)}</Text> : null}
      </View>
      {error && !data ? (
        <ErrorCard error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <View style={styles.loading} testID="tafsir-loading">
          <Shimmer width="100%" height={18} />
          <Shimmer width="100%" height={18} />
          <Shimmer width={220} height={18} />
        </View>
      ) : data.html ? (
        <>
          <TafsirText
            html={data.html}
            blocks={visibleBlocks}
            size={18 * reading.size}
            style={reading.style}
            language={reading.language}
            showArabic={reading.language === 'en' ? reading.showArabic : true}
            highlightedBlock={highlightedBlock}
            onAreaLayout={(y) => {
              readingAreaTop.current = y;
            }}
            onBlockLayout={(index, y) => blockPositions.current.set(index, y)}
          />
          {chunkCount < chunks.length && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.tafsirContinueReading}
              onPress={() => setChunkCount((count) => Math.min(chunks.length, count + 1))}
              style={[styles.continue, { borderColor: j.outline }]}
            >
              <Text style={[styles.continueText, { color: j.goldText }]}>{copy.tafsirContinueReading}</Text>
            </Pressable>
          )}
        </>
      ) : (
        <Text style={[styles.info, { color: j.soft }]}>{copy.tafsirEmpty}</Text>
      )}
    </ScrollView>
  );
}

function readingBackground(style: TafsirReadingStyle, sheetColor: string): string {
  if (style === 'paper') return '#F4ECD8';
  if (style === 'night') return '#15171A';
  if (style === 'highContrast') return '#FFFFFF';
  return sheetColor;
}

function swatchBackground(style: TafsirReadingStyle): string {
  if (style === 'paper') return '#F4ECD8';
  if (style === 'night') return '#15171A';
  if (style === 'highContrast') return '#FFFFFF';
  return '#F9F5EF';
}

function swatchText(style: TafsirReadingStyle): string {
  if (style === 'paper') return '#3B2F22';
  if (style === 'night') return '#D8D4CC';
  if (style === 'highContrast') return '#000000';
  return '#48380F';
}

const styles = StyleSheet.create({
  progressTrack: { height: 2, overflow: 'hidden', borderRadius: 1 },
  progressFill: { height: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { flex: 1, textAlign: 'center' },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.3 },
  actionRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8 },
  actionButton: { minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 22, paddingHorizontal: 10 },
  listenButton: { minHeight: 44, minWidth: 92, paddingHorizontal: 14, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionText: { fontFamily: font.uiSemiBold, fontSize: 14 },
  controls: { gap: 8, borderWidth: 1, borderRadius: 16, padding: 12 },
  sizeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
  sizeButton: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  sizeButtonText: { fontFamily: font.uiSemiBold, fontSize: 18 },
  sizeValue: { minWidth: 56, textAlign: 'center', fontFamily: font.uiMedium, fontSize: 14 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  swatch: { minWidth: 48, minHeight: 44, borderWidth: 2, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  swatchAa: { fontSize: 17 },
  switchRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel: { fontFamily: font.uiMedium, fontSize: 15 },
  info: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  meta: { gap: 2 },
  source: { fontFamily: font.uiMedium, fontSize: 13 },
  ref: { fontFamily: font.uiSemiBold, fontSize: 15 },
  readingTime: { fontFamily: font.ui, fontSize: 13 },
  loading: { gap: 10 },
  continue: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 24, marginTop: 8 },
  continueText: { fontFamily: font.uiSemiBold, fontSize: 15 },
});
