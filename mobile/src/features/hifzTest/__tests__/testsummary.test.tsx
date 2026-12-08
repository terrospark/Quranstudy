import { render, screen } from '@testing-library/react-native';
import { copy } from '../../../copy';
import type { AyahTally } from '../grade';
import { TestSummary } from '../TestSummary';

jest.mock('../../../api/queries', () => ({ useChapters: () => ({ data: [{ id: 1, nameSimple: 'Al-Fatihah' }] }) }));

const open = (tallies: AyahTally[]) =>
  render(
    <TestSummary
      tallies={tallies}
      submit={{ status: 'saved', sent: {}, retry: jest.fn() }}
      learningKeys={new Set()}
      onMarkMemorized={jest.fn()}
      onDone={jest.fn()}
    />,
  );

describe('TestSummary help and slips', () => {
  it('a slip-only tally shows the slips line and no shown-with-help line', async () => {
    await open([{ verseKey: '1:1', words: 4, missed: 0, hinted: 1, shown: 0, slipped: 1 }]);
    expect(screen.getByText(copy.reciteSlips(1))).toBeTruthy();
    expect(screen.queryByText(copy.reciteHelped(1))).toBeNull();
    expect(screen.queryByText(copy.hifzTestAllClear)).toBeNull();
    expect(screen.getByText(copy.hifzTestLookAgain)).toBeTruthy();
  });

  it('lists help and slips on their own lines when a recitation had both', async () => {
    await open([{ verseKey: '1:1', words: 4, missed: 0, hinted: 3, shown: 1, slipped: 2 }]);
    expect(screen.getByText(copy.reciteHelped(1))).toBeTruthy();
    expect(screen.getByText(copy.reciteSlips(2))).toBeTruthy();
  });

  it('falls back to hinted as help for tallies from the other flows', async () => {
    await open([{ verseKey: '1:1', words: 4, missed: 0, hinted: 2 }]);
    expect(screen.getByText(copy.reciteHelped(2))).toBeTruthy();
    expect(screen.queryByText(copy.reciteSlips(1))).toBeNull();
  });
});
