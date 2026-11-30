import AsyncStorage from '@react-native-async-storage/async-storage';
import { mergeTafsirReading, useTafsirReading } from '../../../state/tafsirReading';
import { chunkTafsirBlocks, readingTime, tafsirBlocks } from '../tafsirBlocks';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('tafsir reading preferences', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useTafsirReading.setState({ size: 1, style: 'classic', showArabic: true, language: 'en' });
  });

  it('starts with the readable defaults and persists preference changes', async () => {
    expect(useTafsirReading.getState()).toMatchObject({ size: 1, style: 'classic', showArabic: true, language: 'en' });
    useTafsirReading.getState().setStyle('easy');
    useTafsirReading.getState().setShowArabic(false);
    useTafsirReading.getState().setLanguage('ar');
    useTafsirReading.getState().setSize(1.3);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const saved = await AsyncStorage.getItem('jariya.tafsir-reading');
    expect(saved).toContain('"style":"easy"');
    expect(saved).toContain('"showArabic":false');
    expect(saved).toContain('"language":"ar"');
  });

  it('falls back to English when an old saved Urdu language is loaded', () => {
    const current = useTafsirReading.getState();
    expect(mergeTafsirReading({ language: 'ur' }, current).language).toBe('en');
  });

  it('clamps size to the supported range and keeps one-decimal steps', () => {
    useTafsirReading.getState().setSize(2);
    expect(useTafsirReading.getState().size).toBe(1.6);
    useTafsirReading.getState().setSize(0.2);
    expect(useTafsirReading.getState().size).toBe(0.85);
  });
});

describe('long tafsir helpers', () => {
  it('estimates reading time at 200 words per minute with a one-minute minimum', () => {
    expect(readingTime('one two three')).toBe(1);
    expect(readingTime(Array.from({ length: 401 }, () => 'word').join(' '))).toBe(3);
  });

  it('chunks long passages after four paragraphs and keeps all blocks', () => {
    const blocks = tafsirBlocks('<h2>Heading</h2>' + Array.from({ length: 9 }, (_, i) => `<p>Paragraph ${i + 1}</p>`).join(''));
    const chunks = chunkTafsirBlocks(blocks);
    expect(chunks.map((chunk) => chunk.filter((block) => block.kind === 'p').length)).toEqual([4, 4, 1]);
    expect(chunks.flat()).toEqual(blocks);
  });
});
