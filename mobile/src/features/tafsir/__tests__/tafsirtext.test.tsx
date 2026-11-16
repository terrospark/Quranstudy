import { fireEvent, render, screen } from '@testing-library/react-native';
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
    expect(screen.getByTestId('tafsir-block-0').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ fontFamily: 'Inter-Regular', color: '#D8D4CC' })]),
    );
  });

  it('underlines linked text in high-contrast style', async () => {
    await render(<TafsirText html={'<p>Read <a href="https://example.test">this link</a></p>'} style="highContrast" />);
    expect(screen.getByText('this link').props.style).toEqual(expect.objectContaining({ textDecorationLine: 'underline' }));
  });

  it('collapses Arabic blocks and long inline Arabic runs when Arabic quotes are hidden', async () => {
    await render(<TafsirText html="<p>English words</p><p>الَّذِينَ يُؤْمِنُونَ بِالْغَيْبِ</p><p>They said يُؤْمِنُونَ بِالْغَيْبِ فِي الْآخِرَةِ</p>" showArabic={false} />);
    expect(screen.getAllByLabelText('Expand Arabic quote')).toHaveLength(2);
    expect(screen.getAllByText('Arabic quote ›')).toHaveLength(2);
    await fireEvent.press(screen.getAllByLabelText('Expand Arabic quote')[0]!);
    expect(screen.getByText('الَّذِينَ يُؤْمِنُونَ بِالْغَيْبِ')).toBeTruthy();
  });
});
