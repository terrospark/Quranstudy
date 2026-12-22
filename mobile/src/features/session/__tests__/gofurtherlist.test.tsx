import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';
import { GoFurtherList } from '../GoFurtherList';

const lesson = { verseKey: '1:3', n: 3 };
const labels = () => screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);

it('lists the lesson, reciting from memory and the root, each with its own action', async () => {
  const onLesson = jest.fn();
  const onRecite = jest.fn();
  const onRoot = jest.fn();
  await render(
    <GoFurtherList lesson={lesson} root={{ letters: 'عون', count: 11 }} onLesson={onLesson} onRecite={onRecite} onRoot={onRoot} />,
  );
  expect(screen.getByTestId('go-further')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Go further' })).toBeTruthy();
  expect(labels()).toEqual([
    'Learn this ayah, Continue Al-Fātiḥah · Ayah 3',
    'Recite it from memory, The app listens and follows you',
    'Follow a root, ع و ن appears 11 times in the Quran',
  ]);
  await fireEvent.press(screen.getByTestId('go-further-lesson'));
  await fireEvent.press(screen.getByTestId('go-further-recite'));
  await fireEvent.press(screen.getByTestId('go-further-root'));
  expect(onLesson).toHaveBeenCalledTimes(1);
  expect(onRecite).toHaveBeenCalledTimes(1);
  expect(onRoot).toHaveBeenCalledTimes(1);
});

it('leaves out the lesson and the root when there is none, and counts one time', async () => {
  const view = await render(<GoFurtherList lesson={null} root={null} onLesson={jest.fn()} onRecite={jest.fn()} onRoot={jest.fn()} />);
  expect(labels()).toEqual(['Recite it from memory, The app listens and follows you']);
  await view.rerender(
    <GoFurtherList lesson={null} root={{ letters: 'عون', count: 1 }} onLesson={jest.fn()} onRecite={jest.fn()} onRoot={jest.fn()} />,
  );
  expect(screen.getByRole('button', { name: 'Follow a root, ع و ن appears 1 time in the Quran' })).toBeTruthy();
  await view.rerender(
    <GoFurtherList lesson={null} root={{ letters: 'عون', count: null }} onLesson={jest.fn()} onRecite={jest.fn()} onRoot={jest.fn()} />,
  );
  expect(screen.getByRole('button', { name: 'Follow a root, ع و ن' })).toBeTruthy();
});

it('rows are at least 44 pt tall', async () => {
  await render(<GoFurtherList lesson={lesson} root={{ letters: 'عون', count: 11 }} onLesson={jest.fn()} onRecite={jest.fn()} onRoot={jest.fn()} />);
  for (const row of screen.getAllByRole('button')) {
    expect(StyleSheet.flatten(row.props.style as ViewStyle)?.minHeight).toBeGreaterThanOrEqual(44);
  }
});

it('lays the root line out in the direction of the interface, not of its Arabic letters', async () => {
  await render(<GoFurtherList lesson={null} root={{ letters: 'عون', count: 11 }} onLesson={jest.fn()} onRecite={jest.fn()} onRoot={jest.fn()} />);
  const line = screen.getByText(/appears 11 times in the Quran/);
  expect(StyleSheet.flatten(line.props.style).writingDirection).toBe('ltr');
  // The letters keep their own right-to-left run inside the English sentence.
  expect(line.props.children).toContain('\u2068ع و ن\u2069');
});
