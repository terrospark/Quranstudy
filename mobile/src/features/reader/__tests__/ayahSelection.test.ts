import { neighbourAyah, useAyahSelection } from '../ayahSelection';
import { MATCH_APP_PAPER, MUSHAF_PAPER_IDS, MUSHAF_STYLES, getMushafStyle, matchAppStyle } from '../mushafStyles';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('ayah selection', () => {
  beforeEach(() => useAyahSelection.setState({ verseKey: null, tapSelects: false, show: 'meaning', words: false }));

  it('selects an ayah and clears it on a second tap', () => {
    useAyahSelection.getState().toggle('2:6');
    expect(useAyahSelection.getState().verseKey).toBe('2:6');
    useAyahSelection.getState().toggle('2:7');
    expect(useAyahSelection.getState().verseKey).toBe('2:7');
    useAyahSelection.getState().toggle('2:7');
    expect(useAyahSelection.getState().verseKey).toBeNull();
  });

  it('cycles Meaning, Translit., Arabic and back', () => {
    const seen = [useAyahSelection.getState().show];
    for (let i = 0; i < 3; i += 1) {
      useAyahSelection.getState().cycleShow();
      seen.push(useAyahSelection.getState().show);
    }
    expect(seen).toEqual(['meaning', 'translit', 'arabic', 'meaning']);
  });

  it('drops the selection when the ribbon goes away', () => {
    useAyahSelection.getState().setTapSelects(true);
    useAyahSelection.getState().select('2:6');
    useAyahSelection.getState().setTapSelects(false);
    expect(useAyahSelection.getState()).toMatchObject({ verseKey: null, tapSelects: false });
  });

  it('steps to the neighbouring ayah and stops at the ends of the surah', () => {
    expect(neighbourAyah('2:6', 1, 286)).toBe('2:7');
    expect(neighbourAyah('2:6', -1, 286)).toBe('2:5');
    expect(neighbourAyah('2:1', -1, 286)).toBeNull();
    expect(neighbourAyah('2:286', 1, 286)).toBeNull();
    expect(neighbourAyah('junk', 1, 286)).toBeNull();
  });
});

describe('Match app paper', () => {
  const theme = { dark: false, bg: '#F6F2EA', ink: '#1F1D1A', muted: '#5F5950', accent: '#765722', gold: '#B58932', buttonFill: '#765722', buttonInk: '#FFFFFF', card: '#FFFDF9', cardBorder: '#D9CFBE', tintFill: '#EFE3CC' };

  it('is offered first, ahead of the four printed papers', () => {
    expect(MUSHAF_PAPER_IDS).toEqual([MATCH_APP_PAPER, 'green', 'cyan', 'warm', 'night']);
    // The four printed papers stay the only listed ones, so id-keyed tables keep working.
    expect(Object.keys(MUSHAF_STYLES)).toEqual(['green', 'cyan', 'warm', 'night']);
    // ...but a saved "Match app" survives the settings loader's own-property check.
    expect(Object.prototype.hasOwnProperty.call(MUSHAF_STYLES, MATCH_APP_PAPER)).toBe(true);
  });

  it('takes the page, ink and lines from the app theme', () => {
    const style = matchAppStyle(theme);
    expect(style).toMatchObject({ page: '#F6F2EA', ink: '#1F1D1A', muted: '#5F5950', rule: '#765722', bannerGold: '#B58932', isDark: false, id: 'green' });
    expect(style).toMatchObject({ bannerBand: '#EFE3CC', bannerAccent: '#765722', bannerCartouche: '#FFFDF9', bannerNameInk: '#1F1D1A', highlight: '#EFE3CC', pill: '#FFFDF9', pillBorder: '#D9CFBE' });
    expect(matchAppStyle({ ...theme, dark: true })).toMatchObject({ isDark: true, id: 'night' });
  });

  it('resolves without React, and still falls back to green for an unknown id', () => {
    expect(getMushafStyle(MATCH_APP_PAPER).name).toBe('Match app');
    expect(getMushafStyle(undefined).id).toBe('green');
    expect(getMushafStyle('nope' as never).id).toBe('green');
  });
});
