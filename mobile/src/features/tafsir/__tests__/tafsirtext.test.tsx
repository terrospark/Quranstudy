import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { TafsirText } from '../TafsirText';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('TafsirText reading styles', () => {
  it('uses style-specific font and colours for the reading area', async () => {
    const { getByTestId } = await render(<TafsirText html="<p>Readable words</p>" style="night" />);
    const body = getByTestId('tafsir-reading-area');
    expect(body.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ backgroundColor: '#15171A' })]));
    expect(StyleSheet.flatten(screen.getByTestId('tafsir-block-0').props.style)).toEqual(
      expect.objectContaining({ fontFamily: 'Inter-Regular', color: '#D8D4CC' }),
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

  it('isolates inline Arabic runs from surrounding punctuation in non-Arabic tafsir', async () => {
    await render(<TafsirText html="<p>Before (عربي), after.</p>" language="en" />);
    expect(screen.getByText('\u2067عربي), \u2069')).toBeTruthy();
  });

  it('does not add bidi isolates to Arabic-language tafsir runs', async () => {
    await render(<TafsirText html="<p>قبل عربي، بعد</p>" language="ar" />);
    expect(screen.getByText('قبل عربي، بعد')).toBeTruthy();
    expect(screen.queryByText(/\u2067/)).toBeNull();
  });
});
