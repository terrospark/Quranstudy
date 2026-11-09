import { render, screen } from '@testing-library/react-native';
import { PathStepper } from '../PathStepper';
import { validateTarget } from '../TargetForm';

jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));

const base = { scope: 'juz' as const, juz: 30, fromChapter: null, toChapter: null, pace: null };

describe('validateTarget', () => {
  it('builds the snake_case body the server accepts for a juz', () => {
    expect(validateTarget(base)).toEqual({ ok: true, body: { scope: 'juz', juz: 30 } });
  });

  it('builds a surahs body with a pace, and no juz key', () => {
    expect(validateTarget({ ...base, scope: 'surahs', juz: null, fromChapter: 67, toChapter: 114, pace: 5 })).toEqual({
      ok: true,
      body: { scope: 'surahs', from_chapter: 67, to_chapter: 114, weekly_pace: 5 },
    });
  });

  it.each([0, 31, 1.5, NaN, null])('rejects juz %s', (juz) => {
    expect(validateTarget({ ...base, juz })).toEqual({ ok: false, error: 'Choose a juz from 1 to 30' });
  });

  it('rejects a first surah after the last', () => {
    expect(validateTarget({ ...base, scope: 'surahs', juz: null, fromChapter: 80, toChapter: 70 })).toEqual({
      ok: false,
      error: 'The first surah must come before the last',
    });
  });

  it.each([0, 51, 2.5])('rejects pace %s', (pace) => {
    expect(validateTarget({ ...base, pace })).toEqual({
      ok: false,
      error: 'Pace must be between 1 and 50 ayat a week',
    });
  });
});

describe('PathStepper', () => {
  it('lets stage labels wrap instead of truncating', async () => {
    await render(<PathStepper name="Yusuf" level="learning_letters" onMove={jest.fn()} />);
    for (const label of ['Starting out', 'Learning letters', 'Reading slowly', 'Reading fluently', 'Memorizing']) {
      const text = screen.getByText(label);
      expect(text.props.numberOfLines).toBeUndefined();
      expect(text.props.ellipsizeMode).toBeUndefined();
    }
  });
});
