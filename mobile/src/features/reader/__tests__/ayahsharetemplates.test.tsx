import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { copy } from '../../../copy';
import { contrast } from '../../../theme/contrast';
import { AyahShareCard, buildAyahShareSvg } from '../AyahShareCard';
import {
  SHARE_TEMPLATE_IDS,
  SHARE_TEMPLATE_LABEL,
  sharePalette,
  shareTemplateUsesTheme,
  type ShareTemplateId,
} from '../AyahShareTemplates';
import { uthmanicHafsText } from '../MushafLines';
import { getMushafStyle, MUSHAF_STYLE_IDS } from '../mushafStyles';

jest.mock('../../../haptics', () => ({ haptics: { tick: jest.fn(), select: jest.fn() } }));

const ARABIC = 'ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ';
const LONG_ARABIC = Array.from({ length: 12 }, () => ARABIC).join(' ');
const ART_IDS = SHARE_TEMPLATE_IDS.filter((id) => id !== 'classic');

function card(arabicText = ARABIC) {
  return (
    <AyahShareCard
      verseKey="2:255"
      verseNumber={255}
      arabicText={arabicText}
      englishText="Allah, there is no deity except Him"
      surahNameSimple="Al-Baqarah"
      styleId="green"
      onChangeStyleId={jest.fn()}
    />
  );
}

const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);
const layout = (width: number, height: number) => ({ nativeEvent: { layout: { width, height, x: 0, y: 0 } } });
/** Every string drawn inside the node, in order. */
function textOf(node: { children?: unknown[] } | string | null): string {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  return (node.children ?? []).map((child) => textOf(child as never)).join('');
}

describe('share card art templates', () => {
  it('starts on the classic card, with nothing of the art templates drawn', async () => {
    await render(card());
    expect(screen.getByTestId('share-card-template-classic').props.accessibilityState).toEqual({ selected: true });
    expect(screen.queryByTestId('share-art-layer')).toBeNull();
    expect(screen.queryByTestId(/^share-template-body-/)).toBeNull();
    expect(flat('ayah-share-card-green').backgroundColor).toBe(getMushafStyle('green').page);
    expect(flat('ayah-share-card-green').borderWidth).toBe(1.8);
    expect(screen.getByTestId('share-card-theme-night')).toBeTruthy();
  });

  it('names every template in the chooser', async () => {
    await render(card());
    expect(SHARE_TEMPLATE_IDS).toHaveLength(10);
    for (const id of SHARE_TEMPLATE_IDS) {
      expect(screen.getByTestId(`share-card-template-${id}`).props.accessibilityLabel).toBe(SHARE_TEMPLATE_LABEL[id]());
    }
    expect(SHARE_TEMPLATE_LABEL.sky()).toBe(copy.shareTplSky);
    expect(new Set(SHARE_TEMPLATE_IDS.map((id) => SHARE_TEMPLATE_LABEL[id]())).size).toBe(10);
  });

  it.each(ART_IDS)('draws the %s template with the ayah, meaning and reference', async (id) => {
    await render(card());
    await fireEvent.press(screen.getByTestId(`share-card-template-${id}`));

    expect(screen.getByTestId(`share-card-template-${id}`).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('share-card-template-classic').props.accessibilityState).toEqual({ selected: false });
    const body = screen.getByTestId(`share-template-body-${id}`);
    expect(body).toBeTruthy();
    // The Arabic is the same string the classic card draws, untouched.
    expect(textOf(screen.getByTestId('ayah-share-arabic') as never)).toContain(uthmanicHafsText(ARABIC, false));
    expect(screen.getByTestId('ayah-share-translation')).toHaveTextContent('Allah, there is no deity except Him');
    expect(screen.getByText('Al-Baqarah 2:255 · Jariya')).toBeTruthy();

    // The art is drawn once the card knows its size, and redrawn when the size changes.
    expect(screen.queryByTestId(`share-art-${id}`)).toBeNull();
    await fireEvent(screen.getByTestId('share-art-layer'), 'layout', layout(340, 420));
    expect(screen.getByTestId(`share-art-${id}`).props.width).toBe(340);
    expect(screen.getByTestId(`share-art-${id}`).props.height).toBe(420);
    await fireEvent(screen.getByTestId('share-art-layer'), 'layout', layout(340, 1400));
    expect(screen.getByTestId(`share-art-${id}`).props.height).toBe(1400);

    // Theme chips stay only where the template takes its colours from the theme.
    expect(screen.queryByTestId('share-card-theme-night') !== null).toBe(shareTemplateUsesTheme(id));
  });

  it.each(ART_IDS)('keeps the three shapes and never fixes the height in %s', async (id) => {
    await render(card(LONG_ARABIC));
    await fireEvent.press(screen.getByTestId(`share-card-template-${id}`));
    await fireEvent(screen.getByTestId('ayah-share-card-green'), 'layout', layout(300, 200));
    expect(flat('ayah-share-card-green').minHeight).toBeUndefined();
    await fireEvent.press(screen.getByTestId('share-card-shape-square'));
    expect(flat('ayah-share-card-green').minHeight).toBe(300);
    await fireEvent.press(screen.getByTestId('share-card-shape-story'));
    expect(flat('ayah-share-card-green').minHeight).toBe(533);
    // A minimum only: a long ayah makes the card taller, and nothing inside limits the lines.
    expect(flat('ayah-share-card-green').height).toBeUndefined();
    expect(flat('ayah-share-card-green').maxHeight).toBeUndefined();
    expect(screen.getByTestId('ayah-share-arabic').props.numberOfLines).toBeUndefined();
    expect(textOf(screen.getByTestId('ayah-share-arabic') as never)).toContain(uthmanicHafsText(LONG_ARABIC, false));
  });

  it('goes back to the classic card unchanged', async () => {
    await render(card());
    const before = JSON.stringify(screen.getByTestId('ayah-share-card-green').props.style);
    await fireEvent.press(screen.getByTestId('share-card-template-sky'));
    expect(flat('ayah-share-card-green').borderWidth).toBe(0);
    await fireEvent.press(screen.getByTestId('share-card-template-classic'));
    expect(JSON.stringify(screen.getByTestId('ayah-share-card-green').props.style)).toBe(before);
    expect(screen.queryByTestId('share-art-layer')).toBeNull();
  });

  it('keeps text readable in every template and theme', () => {
    for (const styleId of MUSHAF_STYLE_IDS) {
      for (const id of ART_IDS as ShareTemplateId[]) {
        const p = sharePalette(id, getMushafStyle(styleId));
        expect({ id, styleId, ok: contrast(p.ink, p.bg) >= 7 }).toEqual({ id, styleId, ok: true });
        expect({ id, styleId, ok: contrast(p.accent, p.bg) >= 4.5 }).toEqual({ id, styleId, ok: true });
      }
    }
  });
});

describe('the shared picture', () => {
  const words = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}${i}`);
  const svg = (arabic: string[], meaning: string[]) =>
    buildAyahShareSvg({
      verseKey: '2:282',
      verseNumber: 282,
      arabicText: arabic.join(' '),
      englishText: meaning.join(' '),
      surahNameSimple: 'Al-Baqarah',
      style: getMushafStyle('green'),
    });
  const texts = (out: string) =>
    [...out.matchAll(/<text x="540" y="(\d+)"[^>]*font-size="(\d+)"[^>]*>([^<]*)</g)].map((m) => ({ y: Number(m[1]), size: m[2], text: m[3]! }));

  // 2:282, the longest ayah, has about 130 words.
  it.each([4, 40, 130])('holds every word of an ayah of %i words, clear of the name and the footer', (count) => {
    const arabic = words('w', count);
    const meaning = words('m', count * 2);
    const out = svg(arabic, meaning);
    const lines = texts(out);
    const ayah = lines.filter((l) => l.size === '52');
    const english = lines.filter((l) => l.size === '34');
    expect(ayah.map((l) => l.text).join(' ').split(' ').slice(0, count)).toEqual(arabic);
    expect(english.map((l) => l.text).join(' ').replace(/[“”]/g, '').split(' ')).toEqual(meaning);
    // The name's band ends at 222 and an ayah line rises about its own size above its baseline.
    expect(ayah[0]!.y - 52).toBeGreaterThan(222);
    const footer = lines.find((l) => l.size === '28')!;
    expect(footer.y - english.at(-1)!.y).toBeGreaterThanOrEqual(54);
    const height = Number(/viewBox="0 0 1080 (\d+)"/.exec(out)![1]);
    expect(height).toBeGreaterThanOrEqual(1350);
    expect(footer.y).toBeLessThan(height);
  });
});
