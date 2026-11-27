import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';
import { GoFurtherList } from '../GoFurtherList';

const lesson = { id: 'stage1-lesson-2', title: 'The Opening Du’a', minutes: 8, first: false };

it('lists each optional step as its own row, and the next lesson', async () => {
  const onStep = jest.fn();
  const onLesson = jest.fn();
  await render(<GoFurtherList steps={['review', 'root', 'reflect']} lesson={lesson} onStep={onStep} onLesson={onLesson} />);
  expect(screen.getByTestId('go-further')).toBeTruthy();
  expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
    'Review',
    'Root of the day',
    'Reflect',
    'Next lesson, 8 minutes, The Opening Du’a',
  ]);
  await fireEvent.press(screen.getByRole('button', { name: 'Root of the day' }));
  expect(onStep).toHaveBeenCalledWith('root');
  await fireEvent.press(screen.getByRole('button', { name: 'Next lesson, 8 minutes, The Opening Du’a' }));
  expect(onLesson).toHaveBeenCalledTimes(1);
});

it('says "Your first lesson" before any lesson is done', async () => {
  await render(
    <GoFurtherList steps={[]} lesson={{ id: 'stage1-lesson-1', title: 'Allah', minutes: 5, first: true }} onStep={jest.fn()} onLesson={jest.fn()} />,
  );
  expect(screen.getByRole('button', { name: 'Your first lesson, 5 minutes, Allah' })).toBeTruthy();
});

it('renders nothing with no steps and no lesson', async () => {
  await render(<GoFurtherList steps={[]} lesson={null} onStep={jest.fn()} onLesson={jest.fn()} />);
  expect(screen.queryByTestId('go-further')).toBeNull();
  expect(screen.queryByText('Go further')).toBeNull();
});

it('rows are at least 44 pt tall and never offer reading again', async () => {
  await render(<GoFurtherList steps={['read', 'reflect']} lesson={null} onStep={jest.fn()} onLesson={jest.fn()} />);
  expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Reflect']);
  const style = StyleSheet.flatten(screen.getByRole('button', { name: 'Reflect' }).props.style as ViewStyle);
  expect(style?.minHeight).toBeGreaterThanOrEqual(44);
});
