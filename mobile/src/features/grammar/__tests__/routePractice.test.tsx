import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { copy } from '../../../copy';
import { PRACTICE, practiceFor } from '../practice';
import { ROUTE } from '../route';
import { RoutePracticeScreen } from '../RoutePractice';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { success: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

/** Quran-only marks: small high letters, waqf signs, the end-of-ayah sign, Uthmani alif forms. */
const QURAN_ONLY = /[ۖ-ٰۭٱ۝]/;

describe('Madinah practice data', () => {
  const all = Object.values(PRACTICE).flat();

  it('belongs to real route lessons, with stable unique ids', () => {
    const ids = new Set(ROUTE.map((w) => w.id));
    for (const wp of Object.keys(PRACTICE)) expect(ids.has(wp)).toBe(true);
    expect(new Set(all.map((d) => d.id)).size).toBe(all.length);
    for (const [wp, drills] of Object.entries(PRACTICE)) drills.forEach((d, i) => expect(d.id).toBe(`${wp}.${i + 1}`));
  });

  it('has one right answer per drill, inside the options, with no repeated option', () => {
    for (const d of all) {
      expect(d.answer).toBeGreaterThanOrEqual(0);
      expect(d.answer).toBeLessThan(d.options.length);
      expect(new Set(d.options).size).toBe(d.options.length);
      if (d.ar?.includes('ـــ')) expect(d.optionsAr).toBe(true);
    }
  });

  it('does not always put the right answer first', () => {
    expect(new Set(all.map((d) => d.answer)).size).toBeGreaterThan(1);
  });

  it('holds no Quran script (practice Arabic is plain, never Uthmani)', () => {
    for (const d of all) for (const t of [d.ar ?? '', ...d.options]) expect(QURAN_ONLY.test(t)).toBe(false);
  });

  it('gives every lesson with a Quran gap or a point some practice, except the look-back', () => {
    for (const w of ROUTE) if (w.kind !== 'checkpoint') expect(practiceFor(w.id).length).toBeGreaterThan(0);
  });
});

describe('RoutePracticeScreen', () => {
  it('labels the sentence as not Quran, says try another on a miss, explains on the right pick, then moves on', async () => {
    const [d1, d2] = practiceFor('b1-02');
    await render(<RoutePracticeScreen waypointId="b1-02" />);
    expect(screen.getByTestId(`drill-${d1.id}`)).toBeTruthy();
    expect(screen.getByTestId('drill-not-quran')).toHaveTextContent(copy.routePracticeNotQuran);
    const wrong = d1.options.findIndex((_, i) => i !== d1.answer);
    await fireEvent.press(screen.getByTestId(`drill-option-${wrong}`));
    expect(screen.getByTestId('drill-try')).toBeTruthy();
    expect(screen.queryByTestId('drill-next')).toBeNull();
    await fireEvent.press(screen.getByTestId(`drill-option-${d1.answer}`));
    expect(screen.getByTestId('drill-why')).toHaveTextContent(new RegExp(copy.routePracticeRight));
    await fireEvent.press(screen.getByTestId('drill-next'));
    expect(screen.getByTestId(`drill-${d2.id}`)).toBeTruthy();
  });

  it('fills the gap once the right option is chosen, and the last drill goes back', async () => {
    const drills = practiceFor('b1-14');
    await render(<RoutePracticeScreen waypointId="b1-14" />);
    const d = drills[0];
    expect(screen.getByTestId('drill-sentence')).toHaveTextContent(d.ar!);
    await fireEvent.press(screen.getByTestId(`drill-option-${d.answer}`));
    expect(screen.getByTestId('drill-sentence')).toHaveTextContent(d.ar!.replace('ـــ', d.options[d.answer]));
    await fireEvent.press(screen.getByTestId('drill-next'));
    await fireEvent.press(screen.getByTestId(`drill-option-${drills[1].answer}`));
    await fireEvent.press(screen.getByTestId('drill-next'));
    expect(router.back).toHaveBeenCalled();
  });
});
