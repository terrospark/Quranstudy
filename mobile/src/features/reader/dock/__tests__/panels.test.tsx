import { StyleSheet } from 'react-native';
import { fireEvent, screen, within } from '@testing-library/react-native';
import { MotionChooser, PagePanel, ReadingOptionsSheet, type PagePanelProps, type PaperSwatch } from '..';
import { SCHEMES, draw } from '../__fixtures__/harness';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));

const swatches: PaperSwatch[] = [
  { id: 'auto', label: 'Match app', page: '#FFFFFF', dot: '#111111' },
  { id: 'madinah', label: 'Madinah', page: '#FBF6E9', dot: '#1F6F50' },
  { id: 'night', label: 'Night', page: '#101418', dot: '#C9A24B' },
];

function panelProps(): PagePanelProps {
  return {
    swatches,
    selectedSwatchId: 'madinah',
    onSelectSwatch: jest.fn(),
    paperNote: 'Bars and sheets take this page colour',
    zoomNote: 'Printed 15 lines. A+ moves to Scroll',
    onSmaller: jest.fn(),
    onLarger: jest.fn(),
    tajweedOn: false,
    onToggleTajweed: jest.fn(),
    recallOn: false,
    onToggleRecall: jest.fn(),
    autoScroll: 'off',
    onCycleAutoScroll: jest.fn(),
    onMore: jest.fn(),
    onAllSettings: jest.fn(),
  };
}

describe.each(SCHEMES)('PagePanel (%s)', (scheme) => {
  it('fires every handler', async () => {
    const p = panelProps();
    await draw(<PagePanel {...p} />, scheme);
    await fireEvent.press(screen.getByRole('radio', { name: 'Match app' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Night' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Smaller text' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Larger text' }));
    await fireEvent.press(screen.getByRole('switch', { name: 'Tajweed' }));
    await fireEvent.press(screen.getByRole('switch', { name: 'Recall' }));
    await fireEvent.press(screen.getByRole('switch', { name: 'Auto-scroll' }));
    await fireEvent.press(screen.getByRole('button', { name: 'More: reciter, translation, tafsir, offline' }));
    await fireEvent.press(screen.getByRole('button', { name: 'All reader settings' }));
    expect((p.onSelectSwatch as jest.Mock).mock.calls).toEqual([['auto'], ['night']]);
    for (const fn of [p.onSmaller, p.onLarger, p.onToggleTajweed, p.onToggleRecall, p.onCycleAutoScroll, p.onMore, p.onAllSettings]) {
      expect(fn).toHaveBeenCalledTimes(1);
    }
    expect(screen.getByText('Bars and sheets take this page colour')).toBeTruthy();
    expect(screen.getByText('Printed 15 lines. A+ moves to Scroll')).toBeTruthy();
    expect(screen.getByText('Tajweed colours, test your memory, or hands-free scrolling.')).toBeTruthy();
  });

  it('marks the chosen paper, the switches that are on and the size limits', async () => {
    const p = panelProps();
    const view = await draw(<PagePanel {...p} tajweedOn autoScroll="steady" canSmaller={false} />, scheme);
    expect(screen.getByTestId('paper-madinah').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('paper-auto').props.accessibilityState).toEqual({ selected: false });
    expect(screen.getByTestId('switch-tajweed').props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByTestId('switch-recall').props.accessibilityState).toEqual({ checked: false });
    expect(screen.getByTestId('switch-autoscroll').props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByText('Scroll: Steady')).toBeTruthy();
    expect(screen.getByText('Scrolling by itself. Tap again to change speed.')).toBeTruthy();
    const smaller = screen.getByTestId('text-smaller');
    expect(smaller.props.accessibilityState).toEqual({ disabled: true });
    await fireEvent.press(smaller);
    expect(p.onSmaller).not.toHaveBeenCalled();

    await view.rerender(<PagePanel {...p} tajweedOn />);
    expect(screen.getByText('Tajweed colours come from the Mushaf tajweed font.')).toBeTruthy();
    await view.rerender(<PagePanel {...p} tajweedOn recallOn />);
    expect(screen.getByText('Recall: the words are covered. Tap an ayah to check yourself.')).toBeTruthy();
  });

  it('leaves out what is unavailable', async () => {
    const p = panelProps();
    await draw(
      <PagePanel {...p} tajweedAvailable={false} recallAvailable={false} autoScrollAvailable={false} onMore={undefined} onAllSettings={undefined} />,
      scheme,
      320,
    );
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByTestId('panel-more')).toBeNull();
    expect(screen.queryByTestId('panel-settings')).toBeNull();
    expect(screen.getAllByRole('radio').length).toBe(3);
  });
});

describe.each(SCHEMES)('ReadingOptionsSheet (%s)', (scheme) => {
  const all = () => ({
    onClose: jest.fn(),
    onReciter: jest.fn(),
    onTranslation: jest.fn(),
    onWordScript: jest.fn(),
    onTafsir: jest.fn(),
    onCycleStopAt: jest.fn(),
    onToggleDim: jest.fn(),
    onAllSettings: jest.fn(),
  });

  it('fires every handler and shows each value', async () => {
    const h = all();
    const onDownload = jest.fn();
    await draw(
      <ReadingOptionsSheet
        visible
        {...h}
        reciter="Mishary Alafasy"
        translation="Saheeh International"
        wordScript="Uthmani"
        tafsir="Ibn Kathir"
        stopAt="surah"
        dimWhilePlaying
        download={{ state: 'idle', sizeMb: 180, onDownload }}
      />,
      scheme,
    );
    for (const name of ['Reciter', 'Translation', 'Word script', 'Tafsir book', 'Stop playing at', 'While playing', 'All reader settings']) {
      await fireEvent.press(screen.getByRole('button', { name }));
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Download the Mushaf pages' }));
    await fireEvent.press(screen.getByTestId('reading-options-close'));
    await fireEvent.press(screen.getByTestId('reading-options-scrim'));
    for (const fn of [h.onReciter, h.onTranslation, h.onWordScript, h.onTafsir, h.onCycleStopAt, h.onToggleDim, h.onAllSettings, onDownload]) {
      expect(fn).toHaveBeenCalledTimes(1);
    }
    expect(h.onClose).toHaveBeenCalledTimes(2);
    for (const text of [
      'Reading options',
      'Mishary Alafasy',
      'Saheeh International',
      'Uthmani',
      'Ibn Kathir',
      'End of the surah',
      'Dim other ayahs',
      'Keep the Mushaf on your phone',
      'All 604 page fonts, 180 MB. Pages then open at once, even offline.',
      'Download',
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getByTestId('option-reciter').props.accessibilityValue).toEqual({ text: 'Mishary Alafasy' });
  });

  it('shows download progress and completion as disabled states', async () => {
    const h = all();
    const onDownload = jest.fn();
    const view = await draw(
      <ReadingOptionsSheet visible {...h} dimWhilePlaying={false} download={{ state: 'downloading', progress: 0.42, onDownload }} />,
      scheme,
    );
    expect(screen.getByText('Downloading, 42%. You can keep reading.')).toBeTruthy();
    expect(screen.getByText('42%')).toBeTruthy();
    expect(screen.getByText('End of this page')).toBeTruthy();
    expect(screen.getByText('Leave the page as is')).toBeTruthy();
    const button = screen.getByTestId('option-download');
    expect(button.props.accessibilityState).toEqual({ disabled: true, busy: true });
    await fireEvent.press(button);
    expect(onDownload).not.toHaveBeenCalled();

    await view.rerender(<ReadingOptionsSheet visible {...h} download={{ state: 'done', onDownload }} />);
    expect(screen.getByText('The Mushaf is on your phone')).toBeTruthy();
    expect(screen.getByText('All 604 pages open at once, with no connection.')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
  });

  it('leaves out rows without a handler, the plan’s omissions, and everything when hidden', async () => {
    const onClose = jest.fn();
    const view = await draw(<ReadingOptionsSheet visible onClose={onClose} onReciter={jest.fn()} />, scheme, 320);
    expect(screen.getByTestId('option-reciter')).toBeTruthy();
    for (const id of ['option-translation', 'option-word-script', 'option-tafsir', 'option-stop-at', 'option-while-playing', 'option-download', 'option-all-settings']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    expect(screen.queryByText(/Tajweed colour key/)).toBeNull();
    expect(screen.queryByText(/today/)).toBeNull();
    await view.rerender(<ReadingOptionsSheet visible={false} onClose={onClose} onReciter={jest.fn()} />);
    expect(screen.queryByTestId('reading-options')).toBeNull();
  });
});

describe.each(SCHEMES)('MotionChooser (%s)', (scheme) => {
  it('fires every handler and marks the choice', async () => {
    const onChange = jest.fn();
    const onStart = jest.fn();
    const view = await draw(<MotionChooser visible value="pages" onChange={onChange} onStart={onStart} />, scheme);
    expect(screen.getByText('How would you like to read?')).toBeTruthy();
    expect(screen.getByText('Saved as your default. Change it in reader settings.')).toBeTruthy();
    expect(screen.getByTestId('motion-pages').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('motion-scroll').props.accessibilityState).toEqual({ selected: false });
    await fireEvent.press(screen.getByRole('radio', { name: 'Scroll freely' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Turn pages' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start reading' }));
    expect(onChange.mock.calls).toEqual([['scroll'], ['pages']]);
    expect(onStart).toHaveBeenCalledTimes(1);

    await view.rerender(<MotionChooser visible value="scroll" onChange={onChange} onStart={onStart} />);
    expect(screen.getByTestId('motion-scroll').props.accessibilityState).toEqual({ selected: true });
    await view.rerender(<MotionChooser visible={false} value="scroll" onChange={onChange} onStart={onStart} />);
    expect(screen.queryByTestId('motion-chooser')).toBeNull();
  });

  it('keeps its question in view while the choices scroll, when the sheet is taller than the glass', async () => {
    await draw(<MotionChooser visible value="pages" onChange={jest.fn()} onStart={jest.fn()} />, scheme);
    const scroll = within(screen.getByTestId('motion-chooser-scroll'));
    expect(scroll.queryByText('How would you like to read?')).toBeNull();
    for (const id of ['motion-pages', 'motion-scroll', 'motion-start']) expect(scroll.getByTestId(id)).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('motion-chooser-scroll').props.style)).toMatchObject({ flexGrow: 0, flexShrink: 1 });
  });
});
