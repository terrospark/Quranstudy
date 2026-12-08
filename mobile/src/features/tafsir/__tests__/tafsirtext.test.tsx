import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { TafsirText } from '../TafsirText';
import { useThemeSettings } from '../../../theme/settings';
import { blend, contrast } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('TafsirText colours follow the surface the words sit on', () => {
  const ARABIC = '<p>English words</p><p>الَّذِينَ يُؤْمِنُونَ بِالْغَيْبِ</p>';
  const chip = () => {
    const bg = StyleSheet.flatten(screen.getByLabelText('Expand Arabic quote').props.style).backgroundColor as string;
    const ink = StyleSheet.flatten(screen.getByText('Arabic quote ›').props.style).color as string;
    return { bg, ink };
  };
  afterEach(() => useThemeSettings.setState({ family: 'paper', appearance: 'light' }));

  it('Easy style in a dark app highlights with a wash the light text reads on, not the cream block', async () => {
    useThemeSettings.setState({ family: 'noor', appearance: 'dark' });
    await render(<TafsirText html="<p>Readable words</p>" style="easy" highlightedBlock={0} />);
    const j = palette('noor', true);
    const wash = StyleSheet.flatten(screen.getByTestId('tafsir-block-wrap-0').props.style).backgroundColor as string;
    expect(wash).not.toBe('#F4E4B8');
    const ink = StyleSheet.flatten(screen.getByTestId('tafsir-block-0').props.style).color as string;
    expect(contrast(ink, blend(wash, blend(j.sheet, j.bg)))).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the cream highlight on light surfaces', async () => {
    useThemeSettings.setState({ family: 'noor', appearance: 'light' });
    await render(<TafsirText html="<p>Readable words</p>" style="easy" highlightedBlock={0} />);
    expect(StyleSheet.flatten(screen.getByTestId('tafsir-block-wrap-0').props.style).backgroundColor).toBe('#F4E4B8');
  });

  it('Night style in a light app draws the Arabic chip for its dark page', async () => {
    useThemeSettings.setState({ family: 'noor', appearance: 'light' });
    await render(<TafsirText html={ARABIC} style="night" showArabic={false} />);
    const { bg, ink } = chip();
    expect(contrast(ink, blend(bg, '#15171A'))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['paper', 'highContrast'] as const)('%s style in a dark app draws the Arabic chip for its light page', async (style) => {
    useThemeSettings.setState({ family: 'noor', appearance: 'dark' });
    await render(<TafsirText html={ARABIC} style={style} showArabic={false} />);
    const { bg, ink } = chip();
    expect(bg).toBe('#F2E8CE');
    expect(contrast(ink, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('TafsirText reading styles', () => {
  it('uses style-specific font and colours for the reading area', async () => {
    const { getByTestId } = await render(<TafsirText html="<p>Readable words</p>" style="night" />);
    const body = getByTestId('tafsir-reading-area');
    expect(body.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ backgroundColor: '#15171A' })]));
    expect(StyleSheet.flatten(screen.getByTestId('tafsir-block-0').props.style)).toEqual(
      expect.objectContaining({ fontFamily: 'InstrumentSans-Regular', fontWeight: undefined, color: '#D8D4CC' }),
    );
  });

  it('underlines linked text in high-contrast style', async () => {
    await render(<TafsirText html={'<p>Read <a href="https://example.test">this link</a></p>'} style="highContrast" />);
    expect(StyleSheet.flatten(screen.getByText('this link').props.style)).toEqual(expect.objectContaining({ textDecorationLine: 'underline' }));
  });

  it('collapses Arabic blocks and long inline Arabic runs when Arabic quotes are hidden', async () => {
    await render(<TafsirText html="<p>English words</p><p>الَّذِينَ يُؤْمِنُونَ بِالْغَيْبِ</p><p>They said يُؤْمِنُونَ بِالْغَيْبِ فِي الْآخِرَةِ</p>" showArabic={false} />);
    expect(screen.getAllByLabelText('Expand Arabic quote')).toHaveLength(2);
    expect(screen.getAllByText('Arabic quote ›')).toHaveLength(2);
    await fireEvent.press(screen.getAllByLabelText('Expand Arabic quote')[0]!);
    expect(screen.getByText('الَّذِينَ يُؤْمِنُونَ بِالْغَيْبِ')).toBeTruthy();
  });

  it('underlines whole English glossary terms and shows a neutral definition', async () => {
    await render(<TafsirText html="<p>Taqwa and taqwā are useful; taqwaful is not a match.</p>" language="en" />);
    const matches = screen.getAllByRole('button', { name: /Taqwa:/i });
    expect(matches).toHaveLength(2);
    expect(StyleSheet.flatten(matches[0]!.props.style)).toEqual(expect.objectContaining({
      textDecorationLine: 'underline',
      textDecorationStyle: 'dotted',
    }));
    await fireEvent.press(matches[0]!);
    expect(screen.getByText('Awareness of God that guides a person toward what is right and away from what is wrong.')).toBeTruthy();
  });

  it('renders Arabic commentary right-to-left with its reading font', async () => {
    await render(<TafsirText html="<p>الهداية</p>" language="ar" />);
    const style = StyleSheet.flatten(screen.getByTestId('tafsir-block-0').props.style);
    expect(style).toEqual(expect.objectContaining({ writingDirection: 'rtl' }));
    expect(style).toEqual(expect.objectContaining({ fontFamily: 'NotoKufiArabic-Regular' }));
  });
});
