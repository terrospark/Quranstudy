import { fireEvent, render, screen } from '@testing-library/react-native';
import { ApiError } from '../../../api/errors';
import { useExplainWord, useReportExplanation, useWordExplanation } from '../../../api/explain';
import { useActiveLearnerId, useMe } from '../../../api/queries';
import { useWordRoot } from '../../../api/roots';
import { copy } from '../../../copy';
import { WordExplainSection } from '../WordExplainSection';

jest.mock('../../../api/client', () => ({ api: jest.fn() }));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('../../../api/explain', () => ({
  ...jest.requireActual('../../../api/explain'),
  useWordExplanation: jest.fn(),
  useExplainWord: jest.fn(),
  useReportExplanation: jest.fn(),
}));
jest.mock('../../../api/queries', () => ({ useMe: jest.fn(), useActiveLearnerId: jest.fn() }));
jest.mock('../../../api/roots', () => ({
  useWordRoot: jest.fn(),
  isRootsUnavailable: (e: { code?: string } | null) => e?.code === 'roots_unavailable',
}));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const NOTE = { text: 'The root ḥ-m-d is about praise.', model: 'some/model' };
const ROOT = {
  location: '1:2:1',
  root: { letters: 'حمد', occurrences: 68, forms: 16, meaning: ['praise'] },
  lemma: 'حَمْد',
  formLabel: 'noun',
  gloss: 'All praises',
};
const ADULT = { id: 'a', kind: 'self', childMode: false };
const CHILD = { id: 'c', kind: 'child', childMode: true };

const explainMutate = jest.fn();
const reportMutate = jest.fn();
const mutation = (over: object = {}) => ({
  mutate: explainMutate,
  isPending: false,
  isSuccess: false,
  error: null,
  data: undefined,
  ...over,
});

function setup({
  learners = [ADULT],
  activeId = 'a' as string | null,
  root = { data: ROOT, error: null } as object,
  stored = { data: null, error: null, isPending: false } as object,
  explain = {} as object,
  report = {} as object,
} = {}) {
  (useMe as jest.Mock).mockReturnValue({ data: { learners } });
  (useActiveLearnerId as jest.Mock).mockReturnValue(activeId);
  (useWordRoot as jest.Mock).mockReturnValue(root);
  (useWordExplanation as jest.Mock).mockReturnValue(stored);
  (useExplainWord as jest.Mock).mockReturnValue(mutation(explain));
  (useReportExplanation as jest.Mock).mockReturnValue({
    mutate: reportMutate,
    isPending: false,
    isSuccess: false,
    isError: false,
    ...report,
  });
}

beforeEach(() => jest.clearAllMocks());

describe('WordExplainSection', () => {
  it('offers to explain a word with no stored note, and asks only on a tap', async () => {
    setup();
    await render(<WordExplainSection location="1:2:1" />);
    expect(useWordExplanation).toHaveBeenCalledWith('1:2:1', true);
    expect(screen.getByRole('header', { name: copy.explainHeading })).toBeTruthy();
    expect(explainMutate).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: copy.explainWord }));
    expect(explainMutate).toHaveBeenCalledTimes(1);
  });

  it('shows a stored note straight away with its label and no explain button', async () => {
    setup({ stored: { data: NOTE, error: null, isPending: false } });
    await render(<WordExplainSection location="1:2:1" />);
    expect(screen.getByText(NOTE.text)).toBeTruthy();
    expect(screen.getByText(copy.explainSource)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.explainWord })).toBeNull();
  });

  it('shows the note the explain request returned', async () => {
    setup({ explain: { isSuccess: true, data: NOTE } });
    await render(<WordExplainSection location="1:2:1" />);
    expect(screen.getByText(NOTE.text)).toBeTruthy();
  });

  it('says it is working while the note is made, and the button is busy', async () => {
    setup({ explain: { isPending: true } });
    await render(<WordExplainSection location="1:2:1" />);
    const button = screen.getByRole('button', { name: copy.explaining });
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
  });

  it('explains the daily limit', async () => {
    setup({ explain: { error: new ApiError(429, 'explain_limit', 'server text') } });
    await render(<WordExplainSection location="1:2:1" />);
    expect(screen.getByRole('alert')).toHaveTextContent(copy.explainLimit);
    expect(screen.getByRole('button', { name: copy.explainWord })).toBeTruthy();
  });

  it('says when a note could not be made, and lets the user try again', async () => {
    setup({ explain: { error: new ApiError(502, 'explain_failed', 'x') } });
    await render(<WordExplainSection location="1:2:1" />);
    expect(screen.getByRole('alert')).toHaveTextContent(copy.explainFailed);
    await fireEvent.press(screen.getByRole('button', { name: copy.explainWord }));
    expect(explainMutate).toHaveBeenCalled();
  });

  it('shows the offline message when the phone cannot reach Jariya', async () => {
    setup({ explain: { error: new ApiError(0, 'offline', 'Offline message') } });
    await render(<WordExplainSection location="1:2:1" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Offline message');
  });

  it('reports a note, then thanks the user', async () => {
    setup({ stored: { data: NOTE, error: null, isPending: false } });
    const view = await render(<WordExplainSection location="1:2:1" />);
    await fireEvent.press(screen.getByRole('button', { name: copy.explainReport }));
    expect(reportMutate).toHaveBeenCalledTimes(1);

    setup({ stored: { data: NOTE, error: null, isPending: false }, report: { isSuccess: true } });
    await view.rerender(<WordExplainSection location="1:2:1" />);
    expect(screen.getByText(copy.explainReported)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.explainReport })).toBeNull();
  });

  it('says when a report could not be sent', async () => {
    setup({ stored: { data: NOTE, error: null, isPending: false }, report: { isError: true } });
    await render(<WordExplainSection location="1:2:1" />);
    expect(screen.getByRole('alert')).toHaveTextContent(copy.explainReportFailed);
  });

  describe('is hidden', () => {
    const hidden = async (opts: Parameters<typeof setup>[0]) => {
      setup(opts);
      await render(<WordExplainSection location="1:2:1" />);
      expect(screen.queryByText(copy.explainHeading)).toBeNull();
      expect(screen.queryByText(copy.explainWord)).toBeNull();
    };

    it('when the server has no AI key', () =>
      hidden({ stored: { data: undefined, error: new ApiError(503, 'explain_not_configured'), isPending: false } }));
    it('when the word cannot be explained', () =>
      hidden({ stored: { data: undefined, error: new ApiError(404, 'not_explainable'), isPending: false } }));
    it('when the explain request finds the feature off', () =>
      hidden({ explain: { error: new ApiError(503, 'explain_not_configured') } }));
    it('when the word has no dictionary form', () => hidden({ root: { data: { ...ROOT, lemma: null }, error: null } }));
    it('when roots are not imported', () =>
      hidden({ root: { data: undefined, error: new ApiError(503, 'roots_unavailable') } }));
    it('when the root has not loaded', () => hidden({ root: { data: undefined, error: null } }));
    it('when there is no active learner', () => hidden({ activeId: null }));
    it('when the active learner is in child mode', async () => {
      await hidden({ learners: [ADULT, CHILD], activeId: 'c' });
      expect(useWordExplanation).toHaveBeenCalledWith('1:2:1', false);
    });
  });
});
