import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { router } from '../../navigation/router';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import * as Speech from 'expo-speech';
import { useChapters, useVerses } from '../../api/queries';
import { coversLabel, useTafsir, type TafsirLanguage, type TafsirLevel } from '../../api/tafsir';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useTafsirReading } from '../../state/tafsirReading';
import { markTipSeen } from '../../state/tips';
import { withAlpha } from '../../theme/contrast';
import { readingStyleColors } from '../../theme/readingStyles';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { Icon } from '../../ui/icons';
import { Tip } from '../../ui/Tip';
import { useReaderSettings } from '../reader/readerSettings';
import { AyahPicker } from './AyahPicker';
import type { GlossaryEntry } from './glossary';
import { nextAyah, prevAyah } from './step';
import { TafsirBookPicker } from './TafsirBookPicker';
import { ActionButton, Chip, GLYPHS, Glyph, IconButton, Surface, type TafsirColours } from './TafsirChrome';
import { AyahList, BookPanel, PinnedAyah, StylePanel } from './TafsirPanels';
import { TafsirText } from './TafsirText';
import { blocksText, readingTime, tafsirBlocks } from './tafsirBlocks';
import { bookFor } from './tafsirBooks';
import { partHeading, tafsirParts } from './tafsirParts';
import { TAFSIR_SIZES, sizeStep, useTafsirPrefs } from './tafsirPrefs';
import { tafsirText } from './tafsirText';
import { onlyOne } from '../../ui/tapGuard';

/** The page width, in points, from which Tafsir lays out in two columns. */
/** From this width (every iPad, portrait too) the ayah and its list sit beside the commentary. */
export const WIDE_FROM = 740;
/** Below this the side pane narrows so the commentary keeps a comfortable measure. */
const ROOMY_FROM = 1000;

const SKELETON = ['42%', '100%', '96%', '88%', '100%', '64%', '100%', '92%', '70%'] as const;
const TOAST_MS = 2200;

/** The tafsir of one ayah (or the group of ayahs it is explained with), at three depths. */
export function TafsirSheet({ verseKey, level: initialLevel }: { verseKey: string; level: TafsirLevel }) {
  const j = useJariya();
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 44, bottom: 24, left: 0, right: 0 };
  const [key, setKey] = useState(verseKey);
  const [level, setLevel] = useState<TafsirLevel>(initialLevel);
  // On a wide page (an iPad) the ayah and the ayah list sit beside the commentary.
  const [width, setWidth] = useState(0);
  const wide = width >= WIDE_FROM;
  const [panel, setPanel] = useState<'style' | 'book' | null>(null);
  const [picking, setPicking] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [part, setPart] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [term, setTerm] = useState<GlossaryEntry | null>(null);
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const [speechStatus, setSpeechStatus] = useState<'idle' | 'speaking' | 'paused'>('idle');
  const [highlightedBlock, setHighlightedBlock] = useState<number | null>(null);
  const reading = useTafsirReading();
  const prefs = useTafsirPrefs();
  const recitationPlaying = usePlayer((state) => state.playing);
  const translationId = useReaderSettings((s) => s.translationId);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [headHeight, setHeadHeight] = useState(HEAD_HEIGHT);
  const blockPositions = useRef(new Map<number, number>());
  const readingAreaTop = useRef(0);
  const speechSession = useRef(0);
  const speechQueue = useRef<{ text: string; blockIndex: number }[]>([]);
  const speechIndex = useRef(0);
  const { data, isLoading, error, refetch } = useTafsir(level, key, true, reading.language);
  const chapters = useChapters().data;
  const chapterId = Number(key.split(':')[0]);
  const verses = useVerses(chapterId, translationId).data;
  const versesIn = useCallback((c: number) => chapters?.find((ch) => ch.id === c)?.versesCount, [chapters]);

  const html = data?.html;
  const covers = useMemo(() => data?.covers ?? [key], [data, key]);
  const range = coversLabel(covers);
  const book = bookFor(reading.language, level);
  const bookId = `${reading.language}_${level}` as const;
  const placeId = `${bookId}|${key}`;
  const savedPlace = prefs.places[placeId] ?? 0;
  const blocks = useMemo(() => (html ? tafsirBlocks(html) : []), [html]);
  const parts = useMemo(() => tafsirParts(blocks), [blocks]);
  const readingMinutes = useMemo(() => readingTime(blocksText(blocks)), [blocks]);
  const partIndex = Math.min(part, Math.max(0, parts.length - 1));
  const partBlocks = parts[partIndex] ?? [];
  const hasText = !error && !isLoading && blocks.length > 0;
  const isEmpty = !error && !isLoading && blocks.length === 0;
  const prev = prevAyah(covers, versesIn);
  const next = nextAyah(covers, versesIn);
  const verse = verses?.find((v) => v.verseKey === key);
  const chapterName = chapters?.find((ch) => ch.id === chapterId)?.nameSimple;
  const place = chapterName ? `${chapterName} ${range.text}` : range.text;
  const span = covers.length > 2
    ? tafsirText.spanTo(covers[0]!, covers[covers.length - 1]!)
    : covers.length === 2 ? tafsirText.spanAnd(covers[0]!, covers[1]!) : null;

  // A new ayah, book or language starts at its first part with nothing chosen.
  const token = `${key}|${level}|${reading.language}`;
  const [shownToken, setShownToken] = useState(token);
  if (shownToken !== token) {
    setShownToken(token);
    setPart(0);
    setSelected(null);
    setTerm(null);
  }

  if (recitationPlaying && speechStatus !== 'idle') {
    setSpeechStatus('idle');
    setHighlightedBlock(null);
  }

  const stopSpeech = useCallback(() => {
    speechSession.current += 1;
    speechQueue.current = [];
    speechIndex.current = 0;
    Speech.stop();
    setSpeechStatus('idle');
    setHighlightedBlock(null);
  }, []);

  const speakNext = useRef<() => void>(() => undefined);
  useEffect(() => {
    speakNext.current = () => {
      if (speechIndex.current >= speechQueue.current.length) {
        setSpeechStatus('idle');
        setHighlightedBlock(null);
        return;
      }
      const session = speechSession.current;
      const paragraph = speechQueue.current[speechIndex.current]!;
      setHighlightedBlock(paragraph.blockIndex);
      const y = readingAreaTop.current + (blockPositions.current.get(paragraph.blockIndex) ?? paragraph.blockIndex * 80);
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 72 - (fullScreen || wide ? 0 : headHeight)), animated: true });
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
  });

  useEffect(() => {
    if (recitationPlaying) {
      speechSession.current += 1;
      speechQueue.current = [];
      speechIndex.current = 0;
      Speech.stop();
    }
  }, [recitationPlaying]);

  // Speech belongs to the part on screen: leaving it (or the screen) stops it.
  useEffect(() => {
    return () => stopSpeech();
  }, [key, level, reading.language, partIndex, stopSpeech]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const say = (text: string) => setToast((current) => ({ text, id: (current?.id ?? 0) + 1 }));
  const toTop = () => scrollRef.current?.scrollTo({ y: 0, animated: false });

  const goAyah = (to: string) => {
    void haptics.select();
    setKey(to);
    toTop();
  };

  const goPart = (to: number) => {
    void haptics.select();
    setPart(to);
    setSelected(null);
    setTerm(null);
    prefs.setPlace(placeId, to);
    blockPositions.current.clear();
    toTop();
  };

  const chooseBook = (language: TafsirLanguage, nextLevel: TafsirLevel) => {
    stopSpeech();
    if (language !== reading.language) reading.setLanguage(language);
    setLevel(nextLevel);
    toTop();
  };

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
    const queue = partBlocks
      .map((block, blockIndex) => ({
        text: reading.language === 'en'
          ? block.kind === 'p' && !block.rtl ? block.runs.filter((run) => !run.arabic).map((run) => run.text).join('').trim() : ''
          : block.runs.map((run) => run.text).join('').trim(),
        blockIndex,
      }))
      .filter((item) => item.text.length > 0);
    if (!queue.length) {
      say(tafsirText.nothingToRead);
      return;
    }
    if (recitationPlaying) usePlayer.getState().pause();
    setTerm(null);
    speechSession.current += 1;
    speechQueue.current = queue;
    speechIndex.current = 0;
    setSpeechStatus('speaking');
    speakNext.current();
  };

  const selectBlock = (index: number) => {
    if (speechStatus !== 'idle') stopSpeech();
    setTerm(null);
    setSelected((current) => (current === index ? null : index));
  };

  const passage = () => {
    const block = selected === null ? undefined : partBlocks[selected];
    const text = block ? block.runs.map((run) => run.text).join('').trim() : '';
    return `${text}\n\n${book.name}, ${range.text}`;
  };

  const copyPassage = async () => {
    try {
      // Loaded on use, as the ayah actions do, so the screen opens without the native module.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Clipboard = require('expo-clipboard') as { setStringAsync: (text: string) => Promise<boolean> };
      await Clipboard.setStringAsync(passage());
      say(tafsirText.copied(book.name, range.text));
    } catch {
      await onlyOne('share-sheet', () => Share.share({ message: passage() }));
    }
  };

  const sharePassage = () => {
    void onlyOne('share-sheet', () => Share.share({ message: passage() })).catch(() => undefined);
  };

  const close = () => {
    stopSpeech();
    router.back();
  };

  const openStyle = () => {
    markTipSeen('tafsir');
    setTerm(null);
    setPanel('style');
  };

  const pageColors = readingStyleColors(reading.style, j);
  const isStyled = reading.style !== 'classic';
  const solid = reading.style === 'paper' || reading.style === 'night' || reading.style === 'highContrast';
  const accent = isStyled ? pageColors.accent : j.accent;
  const c: TafsirColours = {
    page: pageColors.background,
    ink: isStyled ? pageColors.text : j.ink,
    heading: isStyled ? pageColors.heading : j.ink,
    muted: isStyled ? withAlpha(pageColors.text, 0.68) : j.muted,
    edge: isStyled ? withAlpha(pageColors.text, 0.16) : j.outline,
    card: isStyled ? withAlpha(pageColors.text, 0.045) : j.card,
    accent: solid ? accent : j.tintInk,
    fill: solid ? accent : j.buttonFill,
    onFill: solid ? pageColors.background : j.buttonInk,
    wash: solid ? withAlpha(accent, 0.15) : j.tintFill,
    gold: j.gold,
    solid,
  };

  const size = TAFSIR_SIZES[sizeStep(reading.size)]!;
  const roomy = prefs.spacing === 'roomy';
  const playing = speechStatus === 'speaking';
  const showHead = !fullScreen;
  const showBar = (wide || !fullScreen) && selected === null;
  const showActs = selected !== null && hasText;
  const showResume = hasText && parts.length > 1 && partIndex === 0 && savedPlace > 0 && savedPlace < parts.length;
  const nextHeading = partHeading(parts[partIndex + 1]);
  const barBottom = Math.max(20, insets.bottom + 8);
  const otherLevel: TafsirLevel = level === 'simple' ? 'moderate' : 'simple';

  const bookRows: (readonly [string, string])[] = [
    [copy.tafsirAuthor, copy.tafsirBookAuthor[bookId]],
    [copy.tafsirLanguage, copy.tafsirBookLanguage[bookId]],
    [tafsirText.level, tafsirText.levelLine[level]],
    [
      tafsirText.thisEntry,
      !hasText ? tafsirText.entryNone(range.text) : span ? tafsirText.entryTogether(span) : tafsirText.entryOne(range.text),
    ],
    [
      tafsirText.length,
      !hasText ? tafsirText.none : parts.length > 1 ? tafsirText.lengthParts(readingMinutes, parts.length) : tafsirText.lengthOne(readingMinutes),
    ],
  ];

  const picker = <TafsirBookPicker language={reading.language} level={level} onChoose={chooseBook} c={c} wide={wide} />;

  const titleButton = (
    <Pressable
      testID="tafsir-choose-ayah"
      accessibilityRole="button"
      accessibilityLabel={tafsirText.chooseAnother(place)}
      accessibilityHint={copy.tafsirChooseAyah}
      onPress={() => setPicking(true)}
      style={styles.title}
    >
      <Text style={[wide ? styles.titleTextWide : styles.titleText, { color: c.ink }]}>{tafsirText.title}</Text>
      <View style={styles.titleSub}>
        <Text numberOfLines={wide ? 2 : 1} style={[wide ? styles.titleRefWide : styles.titleRef, { color: c.muted }]}>
          {wide ? tafsirText.staysHere(place) : place}
        </Text>
        {!wide && <Glyph d={GLYPHS.down} color={c.muted} size={14} />}
      </View>
    </Pressable>
  );

  const aaButton = (
    <IconButton label={tafsirText.readingStyle} onPress={openStyle} expanded={panel === 'style'}>
      <Text style={[styles.aa, { color: c.ink }]}>Aa</Text>
    </IconButton>
  );
  const fullButton = (
    <IconButton testID="tafsir-fullscreen-button" label={tafsirText.fullScreen} onPress={() => setFullScreen(true)}>
      <Glyph d={GLYPHS.full} color={c.ink} />
    </IconButton>
  );

  const header = (
    <Surface c={c} radius={28} style={styles.header} testID="tafsir-header">
      <View style={styles.headerRow}>
        <IconButton label={tafsirText.close} onPress={close}>
          <Glyph d={GLYPHS.down} color={c.ink} />
        </IconButton>
        {titleButton}
        {aaButton}
        {fullButton}
        <IconButton label={prefs.pinned ? tafsirText.hideAyah : tafsirText.showAyah} pressed={prefs.pinned} onPress={() => prefs.setPinned(!prefs.pinned)}>
          <Glyph d={prefs.pinned ? GLYPHS.up : GLYPHS.down} color={c.ink} />
        </IconButton>
      </View>
      {prefs.pinned && verse ? (
        <ScrollView style={styles.pinnedScroll} nestedScrollEnabled>
          <PinnedAyah verse={verse} c={c} />
        </ScrollView>
      ) : null}
      {picker}
    </Surface>
  );

  const side = (
    <View testID="tafsir-side" style={[styles.side, { width: width >= ROOMY_FROM ? 430 : 320, borderRightColor: c.edge }]}>
      <View style={[styles.sideHead, { paddingTop: Math.max(22, insets.top + 8) }]}>
        <IconButton label={tafsirText.close} onPress={close}>
          <Icon name="back" color={c.ink} size={20} />
        </IconButton>
        {titleButton}
      </View>
      {verse ? (
        <View style={[styles.sideCard, { backgroundColor: c.card, borderColor: c.edge }]}>
          <ScrollView nestedScrollEnabled>
            <PinnedAyah verse={verse} c={c} large />
          </ScrollView>
        </View>
      ) : null}
      <AyahList verses={verses ?? []} current={key} c={c} onChoose={goAyah} />
    </View>
  );

  // On a phone the text fills the sheet and scrolls under the header, with the header's height as its top
  // padding. iOS sizes a sheet's scroll view to the whole sheet whatever the layout says, so text stacked
  // below the header was drawn from the sheet's top and its first rows (the tip, the book, the reading time)
  // sat behind the header. The scroll view must stay after the header: as the first child the sheet drew blank.
  const overHead = showHead && !wide;

  const body = (
    <ScrollView
      ref={scrollRef}
      testID="tafsir-scroll"
      style={overHead ? StyleSheet.absoluteFill : styles.flex}
      contentContainerStyle={[
        wide ? styles.bodyWide : styles.body,
        { paddingBottom: barBottom + 100 },
        fullScreen && { paddingTop: Math.max(56, insets.top + 50) },
        overHead && { paddingTop: headHeight + 16 },
      ]}
      scrollIndicatorInsets={overHead ? { top: headHeight } : undefined}
    >
      <View style={wide ? styles.column : styles.stack}>
        <Tip id="tafsir" hidden={panel !== null || fullScreen} />
        <View style={styles.chips}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.tafsirAboutBook(book.name)}
            onPress={() => { setTerm(null); setPanel('book'); }}
            hitSlop={6}
            style={[styles.bookChip, { backgroundColor: c.wash }]}
          >
            <Text style={[styles.bookChipText, { color: c.accent }]}>{book.name}</Text>
            <Glyph d={GLYPHS.info} color={c.accent} size={16} />
          </Pressable>
          {hasText && <Chip text={copy.tafsirMinutesRead(readingMinutes)} c={c} />}
          {hasText && parts.length > 1 && <Chip text={tafsirText.partOf(partIndex + 1, parts.length)} c={c} />}
          {hasText && span && <Chip text={tafsirText.explainsTogether(span)} c={c} />}
        </View>

        {showResume && (
          <View testID="tafsir-resume" style={[styles.resume, { backgroundColor: c.card, borderColor: c.edge }]}>
            <View style={styles.resumeText}>
              <Text style={[styles.resumeTitle, { color: c.ink }]}>{tafsirText.continueReading}</Text>
              <Text style={[styles.resumeSub, { color: c.muted }]}>
                {tafsirText.stoppedAt(savedPlace + 1, parts.length, partHeading(parts[savedPlace]) ?? tafsirText.part(savedPlace + 1))}
              </Text>
            </View>
            <ActionButton label={tafsirText.continue} onPress={() => goPart(savedPlace)} c={c} filled />
            <IconButton label={tafsirText.dismiss} onPress={() => prefs.setPlace(placeId, 0)}>
              <Glyph d={GLYPHS.close} color={c.ink} />
            </IconButton>
          </View>
        )}

        {error ? (
          <View style={[styles.state, { backgroundColor: c.card, borderColor: c.edge }]}>
            <Text accessibilityRole="header" style={[styles.stateTitle, { color: c.ink }]}>{tafsirText.errorTitle}</Text>
            <Text style={[styles.stateBody, { color: c.muted }]}>{tafsirText.errorBody(book.name)}</Text>
            <View style={styles.stateAction}>
              <ActionButton label={tafsirText.tryAgain} onPress={() => void refetch()} c={c} filled />
            </View>
          </View>
        ) : isLoading ? (
          <View testID="tafsir-loading" accessible accessibilityRole="progressbar" accessibilityLabel={tafsirText.loading} style={styles.skeleton}>
            {SKELETON.map((width, index) => (
              <View key={index} style={[styles.bar, { width, backgroundColor: c.wash }]} />
            ))}
          </View>
        ) : isEmpty ? (
          <View style={[styles.state, { backgroundColor: c.card, borderColor: c.edge }]}>
            <Text accessibilityRole="header" style={[styles.stateTitle, { color: c.ink }]}>{tafsirText.emptyTitle}</Text>
            <Text style={[styles.stateBody, { color: c.muted }]}>{tafsirText.emptyBody(book.name, range.text)}</Text>
            <View style={styles.stateAction}>
              <ActionButton label={tafsirText.tryLevel(tafsirText.depths[otherLevel])} onPress={() => chooseBook(reading.language, otherLevel)} c={c} filled />
            </View>
          </View>
        ) : (
          <>
            <TafsirText
              key={`${token}|${partIndex}`}
              html={html ?? ''}
              blocks={partBlocks}
              size={size}
              style={reading.style}
              showArabic={reading.showArabic}
              language={reading.language}
              lineRatio={roomy ? 1.62 : 1.42}
              blockGap={roomy ? 10 : 4}
              typeface={prefs.typeface}
              highlightedBlock={highlightedBlock}
              selectedBlock={selected}
              onBlockPress={selectBlock}
              onTerm={(entry) => { setSelected(null); setTerm((current) => (current?.term === entry.term ? null : entry)); }}
              activeTerm={term?.term ?? null}
              onAreaLayout={(y) => { readingAreaTop.current = y; }}
              onBlockLayout={(index, y) => { blockPositions.current.set(index, y); }}
            />
            <View style={styles.partRow}>
              {partIndex > 0 && <ActionButton label={tafsirText.previousPart} onPress={() => goPart(partIndex - 1)} c={c} />}
              {partIndex < parts.length - 1 ? (
                <ActionButton
                  label={nextHeading ? tafsirText.nextHeading(nextHeading) : tafsirText.nextPart}
                  onPress={() => goPart(partIndex + 1)}
                  c={c}
                  filled
                  grow
                />
              ) : (
                <ActionButton label={tafsirText.backToPage(range.text)} onPress={close} c={c} grow />
              )}
            </View>
          </>
        )}
      </View>
    </ScrollView>
  );

  const bar = (
    <Surface c={c} radius={30} testID="tafsir-bar" style={[styles.bar30, wide ? styles.floatWide : styles.floatPhone, { bottom: barBottom }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.tafsirPrev}
        accessibilityValue={prev ? { text: prev } : undefined}
        accessibilityState={{ disabled: !prev }}
        disabled={!prev}
        onPress={() => prev && goAyah(prev)}
        style={[styles.step, !prev && styles.disabled]}
      >
        <Icon name="back" color={c.ink} size={18} />
        <Text style={[styles.stepText, { color: c.ink }]}>{prev ?? ''}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={playing ? copy.tafsirPauseListening : speechStatus === 'paused' ? copy.tafsirResumeListening : copy.tafsirListen}
        accessibilityState={{ selected: playing }}
        onPress={listen}
        style={[styles.listen, { backgroundColor: c.fill }]}
      >
        <Glyph d={playing ? GLYPHS.pause : GLYPHS.play} color={c.onFill} size={18} filled={!playing} />
        <Text style={[styles.listenText, { color: c.onFill }]}>
          {playing ? tafsirText.pause : speechStatus === 'paused' ? tafsirText.resume : copy.tafsirListen}
        </Text>
      </Pressable>
      {speechStatus !== 'idle' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.tafsirStopListening}
          onPress={stopSpeech}
          style={[styles.stop, { borderColor: c.edge }]}
        >
          <Glyph d={GLYPHS.stop} color={c.ink} size={18} filled />
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.tafsirNext}
        accessibilityValue={next ? { text: next } : undefined}
        accessibilityState={{ disabled: !next }}
        disabled={!next}
        onPress={() => next && goAyah(next)}
        style={[styles.step, !next && styles.disabled]}
      >
        <Text style={[styles.stepText, { color: c.ink }]}>{next ?? ''}</Text>
        <Icon name="chevron" color={c.ink} size={18} />
      </Pressable>
    </Surface>
  );

  const acts = (
    <Surface c={c} radius={26} testID="tafsir-passage-actions" style={[styles.acts, wide ? styles.floatWide : styles.floatPhone, { bottom: barBottom }]}>
      <View accessibilityRole="toolbar" accessibilityLabel={tafsirText.passageActions} style={styles.actsRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={tafsirText.copy} onPress={() => void copyPassage()} style={styles.act}>
          <Glyph d={GLYPHS.copy} color={c.ink} />
          <Text style={[styles.actText, { color: c.ink }]}>{tafsirText.copy}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={tafsirText.share} onPress={sharePassage} style={styles.act}>
          <Glyph d={GLYPHS.share} color={c.ink} />
          <Text style={[styles.actText, { color: c.ink }]}>{tafsirText.share}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={tafsirText.done} onPress={() => setSelected(null)} style={styles.actDone}>
          <Glyph d={GLYPHS.check} color={c.ink} />
        </Pressable>
      </View>
    </Surface>
  );

  const wordCard = term && panel === null && (
    <Surface
      c={c}
      radius={24}
      testID="tafsir-word-meaning"
      style={[styles.word, wide ? styles.wordWide : styles.wordPhone, { bottom: barBottom + 72, borderColor: c.gold, borderWidth: 1.5 }]}
    >
      <View accessibilityLabel={tafsirText.meaningOf(term.term)} style={styles.wordText}>
        <Text style={[styles.wordKicker, { color: c.accent }]}>{tafsirText.wordMeaning.toUpperCase()}</Text>
        <Text style={[styles.wordTerm, { color: c.ink }]}>{term.term}</Text>
        <Text style={[styles.wordDefinition, { color: c.ink }]}>{term.definition}</Text>
        <Text style={[styles.wordNote, { color: c.muted }]}>{tafsirText.notARuling}</Text>
      </View>
      <IconButton label={tafsirText.closeWordMeaning} onPress={() => setTerm(null)}>
        <Glyph d={GLYPHS.close} color={c.ink} />
      </IconButton>
    </Surface>
  );

  const progress = (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.progressTrack, { backgroundColor: c.edge }, showHead && !wide && styles.progressUnderHeader]}
    >
      <View
        testID="tafsir-progress"
        style={[styles.progressFill, { width: `${hasText ? Math.round(((partIndex + 1) / parts.length) * 100) : 0}%`, backgroundColor: c.accent }]}
      />
    </View>
  );

  const main = (
    <View style={styles.flex}>
      {overHead && (
        <View style={styles.headOver} onLayout={(event) => setHeadHeight(Math.ceil(event.nativeEvent.layout.height))}>
          {header}
        </View>
      )}
      {showHead && wide && (
        <View style={[styles.controlsWide, { paddingTop: Math.max(20, insets.top + 6) }]}>
          {picker}
          <View style={styles.flex} />
          {aaButton}
          {fullButton}
        </View>
      )}
      {progress}
      {body}
      {fullScreen && (
        <Surface c={c} radius={22} style={[styles.leave, { top: wide ? Math.max(16, insets.top + 6) : Math.max(50, insets.top + 6), right: wide ? 20 : 12 }]}>
          <IconButton label={tafsirText.leaveFullScreen} onPress={() => setFullScreen(false)}>
            <Glyph d={GLYPHS.leaveFull} color={c.ink} />
          </IconButton>
        </Surface>
      )}
      {toast && (
        <View pointerEvents="none" style={[styles.toastWrap, { bottom: barBottom + 72 }]}>
          <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.toast, { backgroundColor: c.ink }]}>
            <Text style={[styles.toastText, { color: c.page }]}>{toast.text}</Text>
          </View>
        </View>
      )}
      {wordCard}
      {showActs ? acts : showBar ? bar : null}
    </View>
  );

  const content = (
    <View
      testID="tafsir-layout"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.root, wide && styles.rootWide, { backgroundColor: c.page }]}
    >
      {wide && !c.solid && <TafsirWash gold={c.gold} accent={c.accent} />}
      {wide && showHead && side}
      {main}
      {panel === 'style' && (
        <StylePanel
          c={c}
          wide={wide}
          fullScreen={fullScreen}
          onFullScreen={(on) => { setFullScreen(on); if (on) setPanel(null); }}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'book' && (
        <BookPanel title={book.name} about={copy.tafsirBookAbout[bookId]} rows={bookRows} c={c} wide={wide} onClose={() => setPanel(null)} />
      )}
      <AyahPicker
        visible={picking}
        chapters={chapters}
        current={key}
        colours={{ background: c.page, ink: c.ink, mutedInk: c.muted, borderInk: c.edge, cardBg: c.card, accentInk: c.accent, accentFaint: c.wash }}
        onChoose={(to) => {
          setPicking(false);
          setKey(to);
          toTop();
        }}
        onClose={() => setPicking(false)}
      />
    </View>
  );

  if (fullScreen) {
    return (
      <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={() => setFullScreen(false)}>
        <View testID="tafsir-fullscreen-modal" style={styles.flex}>
          {content}
        </View>
      </Modal>
    );
  }
  return content;
}

/** The phone header before it is measured: its button row and the book picker. */
const HEAD_HEIGHT = 118;

const styles = StyleSheet.create({
  headOver: { zIndex: 2 },
  flex: { flex: 1, minHeight: 0 },
  root: { flex: 1 },
  rootWide: { flexDirection: 'row' },
  disabled: { opacity: 0.4 },

  header: { borderTopLeftRadius: 0, borderTopRightRadius: 0, paddingTop: 10, paddingHorizontal: 10, paddingBottom: 10, gap: 8, zIndex: 2 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  title: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', gap: 1 },
  titleText: { fontFamily: font.uiSemiBold, fontSize: 17 },
  titleTextWide: { fontFamily: font.uiSemiBold, fontSize: 20 },
  titleSub: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  titleRef: { fontFamily: font.ui, fontSize: 12, flexShrink: 1 },
  titleRefWide: { fontFamily: font.ui, fontSize: 13, flexShrink: 1 },
  aa: { fontFamily: font.uiSemiBold, fontSize: 15 },
  pinnedScroll: { maxHeight: 190, flexGrow: 0 },

  side: { paddingHorizontal: 16, paddingBottom: 16, gap: 12, borderRightWidth: 1 },
  sideHead: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 22 },
  sideCard: { maxHeight: 330, borderRadius: 20, borderWidth: 1, paddingVertical: 16, paddingHorizontal: 14 },
  controlsWide: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 20, paddingHorizontal: 20, paddingBottom: 12 },

  progressTrack: { height: 3 },
  progressUnderHeader: { marginTop: -3, marginHorizontal: 28 },
  progressFill: { height: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },

  body: { paddingTop: 16, paddingHorizontal: 12 },
  bodyWide: { paddingTop: 20, paddingHorizontal: 24 },
  stack: { gap: 14 },
  column: { gap: 14, width: '100%', maxWidth: 660, alignSelf: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingHorizontal: 8 },
  bookChip: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderRadius: 12 },
  bookChipText: { fontFamily: font.uiSemiBold, fontSize: 12 },
  resume: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingRight: 10, paddingLeft: 16, marginHorizontal: 4, borderRadius: 20, borderWidth: 1 },
  resumeText: { flex: 1, minWidth: 0, gap: 1 },
  resumeTitle: { fontFamily: font.uiSemiBold, fontSize: 14 },
  resumeSub: { fontFamily: font.ui, fontSize: 12 },
  state: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 8 },
  stateTitle: { fontFamily: font.uiSemiBold, fontSize: 16 },
  stateBody: { fontFamily: font.ui, fontSize: 14, lineHeight: 21 },
  stateAction: { alignSelf: 'flex-start', marginTop: 4 },
  skeleton: { gap: 12, paddingHorizontal: 8, paddingVertical: 6 },
  bar: { height: 14, borderRadius: 7 },
  partRow: { flexDirection: 'row', gap: 8, paddingTop: 4, paddingHorizontal: 8 },

  floatPhone: { position: 'absolute', left: 12, right: 12 },
  floatWide: { position: 'absolute', width: 460, alignSelf: 'center' },
  bar30: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6 },
  step: { flex: 1, height: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  stepText: { fontFamily: font.uiSemiBold, fontSize: 13 },
  listen: { flex: 1.5, height: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  listenText: { fontFamily: font.uiSemiBold, fontSize: 14 },
  stop: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  acts: { padding: 6 },
  actsRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  act: { flex: 1, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 2 },
  actText: { fontFamily: font.uiSemiBold, fontSize: 11 },
  actDone: { width: 48, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  word: { position: 'absolute', flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 14, paddingLeft: 16, paddingRight: 6, zIndex: 3 },
  wordPhone: { left: 12, right: 12 },
  wordWide: { right: 24, width: 380 },
  wordText: { flex: 1, gap: 4 },
  wordKicker: { fontFamily: font.uiSemiBold, fontSize: 11, letterSpacing: 0.6 },
  wordTerm: { fontFamily: font.uiSemiBold, fontSize: 18 },
  wordDefinition: { fontFamily: font.ui, fontSize: 14, lineHeight: 21 },
  wordNote: { fontFamily: font.ui, fontSize: 12, lineHeight: 17 },

  leave: { position: 'absolute', zIndex: 4 },
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 5 },
  toast: { borderRadius: 20, paddingVertical: 10, paddingHorizontal: 16, maxWidth: '90%' },
  toastText: { fontFamily: font.uiSemiBold, fontSize: 13, textAlign: 'center' },
});

/** The iPad page's soft light: gold from the bottom right, a lavender breath from the top. */
function TafsirWash({ gold, accent }: { gold: string; accent: string }) {
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs>
        <RadialGradient id="tafsirGold" cx="100%" cy="100%" r="70%">
          <Stop offset="0" stopColor={gold} stopOpacity={0.22} />
          <Stop offset="1" stopColor={gold} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="tafsirTop" cx="70%" cy="0%" r="55%">
          <Stop offset="0" stopColor={accent} stopOpacity={0.12} />
          <Stop offset="1" stopColor={accent} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#tafsirGold)" />
      <Rect width="100%" height="100%" fill="url(#tafsirTop)" />
    </Svg>
  );
}
