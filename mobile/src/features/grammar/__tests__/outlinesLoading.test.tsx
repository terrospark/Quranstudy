import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { Outlines } from '../outlineSource';
import { TaughtWord } from '../TaughtWord';

const mockReads: { resolve: (o: Outlines) => void; reject: (e: Error) => void }[] = [];
jest.mock('../outlineSource', () => ({
  readOutlinesSync: () => undefined,
  readOutlines: () => new Promise((resolve, reject) => mockReads.push({ resolve, reject })),
}));

const WORD = 'بَيْتٌ';
const height = () => StyleSheet.flatten(screen.getByTestId('w').props.style).height;

// One story, in order: the outlines are kept for the whole app once they are read.
it('keeps the place of a word until its outlines are read, falls back to text, and tries again', async () => {
  await render(<TaughtWord testID="w" text={WORD} size={34} />);
  expect(screen.queryByText(WORD)).toBeNull();
  expect(screen.getByTestId('w').props.accessibilityLabel).toBe(WORD);
  const kept = height();
  expect(kept).toBeGreaterThan(0);

  await act(async () => mockReads[0].reject(new Error('unreadable')));
  expect(screen.getByText(WORD)).toBeTruthy();
  await screen.unmount();

  await render(<TaughtWord testID="w" text={WORD} size={34} />);
  expect(mockReads).toHaveLength(2);
  const fs = jest.requireActual('fs') as { readFileSync(p: string, e: string): string };
  const file = (jest.requireActual('path') as { join(...p: string[]): string }).join(__dirname, '../../../../assets/data/taught-words.outlines');
  await act(async () => mockReads[1].resolve(JSON.parse(fs.readFileSync(file, 'utf8')) as Outlines));
  expect(screen.getAllByTestId('glyph').length).toBeGreaterThan(0);
  expect(height()).toBe(kept);
});
