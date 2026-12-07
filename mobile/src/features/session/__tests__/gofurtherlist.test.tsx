import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';
import { GoFurtherList } from '../GoFurtherList';

const lesson = { id: 'stage1-lesson-2', title: 'The Opening Du’a', minutes: 8, first: false };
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
    'Take your next lesson, The Opening Du’a, 8 minutes',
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

it('says "Take your first lesson" before any lesson is done, with a singular minute', async () => {
  await render(
    <GoFurtherList
      lesson={{ id: 'stage1-lesson-1', title: 'Allah', minutes: 1, first: true }}
      root={null}
      onLesson={jest.fn()}
      onRecite={jest.fn()}
      onRoot={jest.fn()}
    />,
  );
  expect(screen.getByRole('button', { name: 'Take your first lesson, Allah, 1 minute' })).toBeTruthy();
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
