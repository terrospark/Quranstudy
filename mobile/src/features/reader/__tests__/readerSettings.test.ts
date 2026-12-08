import { hasCustomReaderVisualSettings, layoutNeedsWordTimings, mergeReaderSettings, migrateReaderSettings, readerSurface, useReaderSettings } from '../readerSettings';
import { READER_TRANSLATIONS } from '../translations';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('reader settings persistence defaults', () => {
  it('offers Hausa and no Urdu translations', () => {
    expect(READER_TRANSLATIONS).toContainEqual({ id: 115, name: 'Abubakar Mahmood Jummi', language: 'ha' });
    expect(READER_TRANSLATIONS.map(({ id }) => id)).toEqual([20, 85, 84, 19, 22, 203, 115]);
  });
  it('starts with the reader defaults for the new preferences', () => {
    expect(useReaderSettings.getState()).toMatchObject({
      showWordMeanings: true,
      tajweed: false,
      translationId: 20,
      reciterKind: 'ayah',
      reciterSource: 'qf',
      translationScale: 1,
      readerStyle: 'classic',
      keepScreenOn: false,
      layout: 'wordByWord',
      highlightStyle: 'glow',
    });
    expect(useReaderSettings.getState()).not.toHaveProperty('edition');
  });

  it('fills new preferences with defaults when hydrating an older saved state', () => {
    const migrated = mergeReaderSettings({ fontScale: 1.2, script: 'indopak', showTranslation: false, translationId: 85 }, useReaderSettings.getState());
    expect(migrated).toMatchObject({
      fontScale: 1.2,
      script: 'indopak',
      showTranslation: false,
      translationId: 85,
      reciterKind: 'ayah',
      reciterSource: 'qf',
      showWordMeanings: true,
      tajweed: false,
      translationScale: 1,
      readerStyle: 'classic',
      keepScreenOn: false,
      layout: 'wordByWord',
      highlightStyle: 'glow',
    });
    expect(migrated).not.toHaveProperty('edition');
    expect(migrated.setTranslation).toBe(useReaderSettings.getState().setTranslation);
  });

  it('falls back to Uthmani and Saheeh International for unknown persisted choices', () => {
    const merged = mergeReaderSettings({ script: 'unknown', translationId: 234, layout: 'columns', edition: 'other', highlightStyle: 'pulse' }, useReaderSettings.getState());
    expect(merged.script).toBe('uthmani');
    expect(merged.translationId).toBe(20);
    expect(merged.layout).toBe('wordByWord');
    expect(merged).not.toHaveProperty('edition');
    expect(merged.highlightStyle).toBe('glow');
  });

  it('moves readers saved before Glow became the default onto Glow once', () => {
    expect(migrateReaderSettings({ highlightStyle: 'box', fontScale: 1.2 }, 0)).toEqual({ highlightStyle: 'glow', fontScale: 1.2 });
    expect(migrateReaderSettings({ highlightStyle: 'box' }, 1)).toEqual({ highlightStyle: 'box' });
    expect(migrateReaderSettings(null, 0)).toBeNull();
  });

  it('honours a saved Mushaf choice and drops a saved edition', () => {
    const merged = mergeReaderSettings({ layout: 'mushaf', edition: 'madinah-print' }, useReaderSettings.getState());
    expect(merged.layout).toBe('mushaf');
    expect(merged).not.toHaveProperty('edition');
  });
});

describe('how the Mushaf moves', () => {
  const current = () => useReaderSettings.getState();

  it('a fresh install reads in Study, turns pages, and has not been asked yet', () => {
    expect(current()).toMatchObject({ layout: 'wordByWord', mushafMotion: 'pages', motionChosen: false });
  });

  it('a saved Free roam becomes the Mushaf scrolling, without asking again', () => {
    const merged = mergeReaderSettings({ layout: 'freeroam' }, current());
    expect(merged).toMatchObject({ layout: 'mushaf', mushafMotion: 'scroll', motionChosen: true });
    expect(readerSurface(merged)).toBe('scroll');
  });

  it('a Mushaf saved before the motion existed keeps turning pages, without asking again', () => {
    const merged = mergeReaderSettings({ layout: 'mushaf' }, current());
    expect(merged).toMatchObject({ layout: 'mushaf', mushafMotion: 'pages', motionChosen: true });
    expect(readerSurface(merged)).toBe('pages');
  });

  it('a saved Study stays Study and is asked on first opening the Mushaf', () => {
    const merged = mergeReaderSettings({ layout: 'wordByWord' }, current());
    expect(merged).toMatchObject({ layout: 'wordByWord', mushafMotion: 'pages', motionChosen: false });
    expect(readerSurface(merged)).toBe('study');
  });

  it('a state saved after the change comes back as it was saved', () => {
    expect(mergeReaderSettings({ layout: 'mushaf', mushafMotion: 'scroll', motionChosen: true }, current()))
      .toMatchObject({ layout: 'mushaf', mushafMotion: 'scroll', motionChosen: true });
    expect(mergeReaderSettings({ layout: 'wordByWord', mushafMotion: 'scroll', motionChosen: true }, current()))
      .toMatchObject({ layout: 'wordByWord', mushafMotion: 'scroll', motionChosen: true });
    // Welcome picked the Mushaf but the chooser was never answered: still to be asked.
    expect(mergeReaderSettings({ layout: 'mushaf', mushafMotion: 'pages', motionChosen: false }, current()))
      .toMatchObject({ layout: 'mushaf', mushafMotion: 'pages', motionChosen: false });
  });

  it('an unknown saved motion falls back to pages', () => {
    expect(mergeReaderSettings({ layout: 'wordByWord', mushafMotion: 'sideways' }, current()))
      .toMatchObject({ mushafMotion: 'pages', motionChosen: false });
  });

  it('picking a motion records the choice and leaves the layout alone', () => {
    useReaderSettings.setState({ layout: 'wordByWord', mushafMotion: 'pages', motionChosen: false });
    current().setMushafMotion('scroll');
    expect(current()).toMatchObject({ layout: 'wordByWord', mushafMotion: 'scroll', motionChosen: true });
    useReaderSettings.setState({ mushafMotion: 'pages', motionChosen: false });
  });

  it('a migrated Free roam keeps its whole-surah reciter, which only Study cannot play', () => {
    const merged = mergeReaderSettings({ layout: 'freeroam', reciterId: 155, reciterKind: 'chapter', reciterSource: 'qf' }, current());
    expect(merged).toMatchObject({ reciterId: 155, reciterKind: 'chapter', reciterSource: 'qf' });
    expect(layoutNeedsWordTimings('mushaf')).toBe(false);
    expect(layoutNeedsWordTimings('wordByWord')).toBe(true);
  });
});

describe('glow colour', () => {
  it('falls back to the page colour for unknown saved values', () => {
    const { mergeReaderSettings, useReaderSettings: store } = jest.requireActual('../readerSettings');
    const current = store.getState();
    expect(mergeReaderSettings({ glowColour: 'neon' }, current).glowColour).toBe('accent');
    expect(mergeReaderSettings({ glowColour: 'rose' }, current).glowColour).toBe('rose');
  });
});

describe('resetVisualSettings', () => {
  it('detects customized visual settings and resets them while preserving reciter and translation', () => {
    useReaderSettings.setState({
      fontScale: 1.3,
      translationScale: 1.2,
      script: 'indopak',
      showTranslation: false,
      showWordMeanings: false,
      tajweed: true,
      readerStyle: 'night',
      highlightStyle: 'box',
      glowColour: 'emerald',
      mushafStyle: 'warm',
      keepScreenOn: true,
      reciterId: 2,
      reciterKind: 'chapter',
      reciterSource: 'qf',
      translationId: 85,
    });
    expect(hasCustomReaderVisualSettings(useReaderSettings.getState())).toBe(true);

    useReaderSettings.getState().resetVisualSettings();
    const after = useReaderSettings.getState();
    expect(hasCustomReaderVisualSettings(after)).toBe(false);
    expect(after).toMatchObject({
      fontScale: 1,
      translationScale: 1,
      script: 'uthmani',
      showTranslation: true,
      showWordMeanings: true,
      tajweed: false,
      readerStyle: 'classic',
      highlightStyle: 'glow',
      glowColour: 'accent',
      mushafStyle: 'green',
      keepScreenOn: false,
      reciterId: 2,
      reciterKind: 'chapter',
      reciterSource: 'qf',
      translationId: 85,
    });
  });
});

describe('reciter kind setting', () => {
  it('keeps legacy reciters as ayah files, and carries Yasser ad-Dossari over from his old number', () => {
    const current = useReaderSettings.getState();
    expect(mergeReaderSettings({ reciterId: 97 }, current).reciterKind).toBe('ayah');
    expect(mergeReaderSettings({ reciterId: 97, reciterKind: 'chapter' }, current)).toMatchObject({
      reciterId: 92,
      reciterKind: 'chapter',
      reciterSource: 'mp3quran',
    });
    current.setReciter(172, 'chapter');
    expect(useReaderSettings.getState()).toMatchObject({ reciterId: 172, reciterKind: 'chapter' });
  });

  it('migrates old reciters to QF and persists AlQuranCloud string identifiers separately', () => {
    const current = useReaderSettings.getState();
    expect(mergeReaderSettings({ reciterId: 7 }, current).reciterSource).toBe('qf');
    const external = mergeReaderSettings(
      { reciterId: 'ar.muhammadjibreel', reciterSource: 'alquranCloud', layout: 'mushaf' },
      current,
    );
    expect(external).toMatchObject({
      reciterId: 'ar.muhammadjibreel',
      reciterKind: 'ayah',
      reciterSource: 'alquranCloud',
    });
    current.setReciter('ar.muhammadjibreel', 'ayah', 'alquranCloud');
    expect(useReaderSettings.getState()).toMatchObject({
      reciterId: 'ar.muhammadjibreel',
      reciterKind: 'ayah',
      reciterSource: 'alquranCloud',
    });
  });

  it('falls back to Mishari al-Afasy when the saved reciter is no longer offered', () => {
    const dropped = mergeReaderSettings({ reciterId: 'ar.parhizgar', reciterKind: 'ayah', reciterSource: 'alquranCloud' }, useReaderSettings.getState());
    expect([dropped.reciterId, dropped.reciterKind, dropped.reciterSource]).toEqual([7, 'ayah', 'qf']);
    const kept = mergeReaderSettings({ reciterId: 81, reciterKind: 'chapter', reciterSource: 'mp3quran', layout: 'mushaf' }, useReaderSettings.getState());
    expect([kept.reciterId, kept.reciterKind, kept.reciterSource]).toEqual([81, 'chapter', 'mp3quran']);
  });
});

describe('one reciter per reading mode', () => {
  beforeEach(() => {
    useReaderSettings.setState({
      layout: 'wordByWord',
      reciterId: 7,
      reciterKind: 'ayah',
      reciterSource: 'qf',
      wordReciter: { id: 7, kind: 'ayah', source: 'qf' },
      readingReciter: { id: 7, kind: 'ayah', source: 'qf' },
    });
  });

  it('remembers the Mushaf pick separately from the Word by word one', () => {
    const s = useReaderSettings.getState();
    s.setLayout('mushaf');
    useReaderSettings.getState().setReciter(155, 'chapter', 'qf');
    useReaderSettings.getState().setLayout('wordByWord');
    expect(useReaderSettings.getState()).toMatchObject({ reciterId: 7, reciterSource: 'qf' });
    useReaderSettings.getState().setLayout('mushaf');
    useReaderSettings.getState().setMushafMotion('scroll');
    expect(useReaderSettings.getState()).toMatchObject({ reciterId: 155, reciterKind: 'chapter', reciterSource: 'qf' });
  });

  it('upgrades a single saved reciter: kept for reading, Afasy for Word by word when it lacks word timings', () => {
    const current = useReaderSettings.getState();
    const merged = mergeReaderSettings({ reciterId: 155, reciterKind: 'chapter', reciterSource: 'qf', layout: 'wordByWord' }, current);
    expect(merged.readingReciter).toEqual({ id: 155, kind: 'chapter', source: 'qf' });
    expect(merged.wordReciter).toEqual({ id: 7, kind: 'ayah', source: 'qf' });
    expect([merged.reciterId, merged.reciterSource]).toEqual([7, 'qf']);
    const reading = mergeReaderSettings({ reciterId: 155, reciterKind: 'chapter', reciterSource: 'qf', layout: 'mushaf' }, current);
    expect([reading.reciterId, reading.reciterSource]).toEqual([155, 'qf']);
  });

  it('moves a saved reciter to its word-timed recording, so it now works in Word by word too', () => {
    const current = useReaderSettings.getState();
    const merged = mergeReaderSettings({ reciterId: 30, reciterKind: 'chapter', reciterSource: 'mp3quran', layout: 'wordByWord' }, current);
    expect(merged.wordReciter).toEqual({ id: 13, kind: 'chapter', source: 'qf' });
    expect(merged.readingReciter).toEqual({ id: 13, kind: 'chapter', source: 'qf' });
    const cloud = mergeReaderSettings({ reciterId: 'ar.hudhaify', reciterKind: 'ayah', reciterSource: 'alquranCloud', layout: 'mushaf' }, current);
    expect([cloud.reciterId, cloud.reciterKind, cloud.reciterSource]).toEqual([74, 'chapter', 'mp3quran']);
  });

  it('keeps ayah highlighting on by default and remembers turning it off', () => {
    expect(mergeReaderSettings({}, useReaderSettings.getState()).followRecitation).toBe(true);
    expect(mergeReaderSettings({ followRecitation: false }, useReaderSettings.getState()).followRecitation).toBe(false);
  });

  it('saves the word-line choices so they survive a restart', () => {
    const { useReaderSettings } = require('../readerSettings');
    const kept = useReaderSettings.persist.getOptions().partialize!({
      ...useReaderSettings.getState(),
      showTransliteration: true,
      showKnownWords: false,
      recallMode: true,
      pronounceOnTap: true,
      dimWhilePlaying: true,
    }) as Record<string, unknown>;
    expect(kept).toMatchObject({ showTransliteration: true, showKnownWords: false, recallMode: true, pronounceOnTap: true, dimWhilePlaying: true });
  });

  it('the word line is one choice of three, and meaning wins when an older save has both on', () => {
    const { wordLineOf } = require('../readerSettings');
    const set = useReaderSettings.getState().setWordLine;
    set('translit');
    expect(useReaderSettings.getState()).toMatchObject({ showWordMeanings: false, showTransliteration: true });
    expect(wordLineOf(useReaderSettings.getState())).toBe('translit');
    set('arabic');
    expect(useReaderSettings.getState()).toMatchObject({ showWordMeanings: false, showTransliteration: false });
    expect(wordLineOf(useReaderSettings.getState())).toBe('arabic');
    set('meaning');
    expect(wordLineOf(useReaderSettings.getState())).toBe('meaning');
    expect(wordLineOf({ showWordMeanings: true, showTransliteration: true })).toBe('meaning');
  });
});
