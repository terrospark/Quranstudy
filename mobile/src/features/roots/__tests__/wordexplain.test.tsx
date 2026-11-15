import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { ApiError } from '../../../api/errors';
import {
  useExplainedNote,
  useExplainPartial,
  useExplainWord,
  useIsExplaining,
  useReportExplanation,
} from '../../../api/explain';
import { useActiveLearnerId, useMe } from '../../../api/queries';
import { useWordRoot } from '../../../api/roots';
import { copy } from '../../../copy';
import { WordExplainSection } from '../WordExplainSection';

jest.mock('../../../api/client', () => ({ api: jest.fn() }));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('../../../api/explain', () => ({
  ...jest.requireActual('../../../api/explain'),
  useExplainedNote: jest.fn(),
  useIsExplaining: jest.fn(),
  useExplainWord: jest.fn(),
  useExplainPartial: jest.fn(),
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
let announce: jest.SpyInstance;

type Setup = {
  learners?: object[];
  activeId?: string | null;
  root?: object;
  note?: object | null;
  inFlight?: boolean;
  partial?: string;
  explain?: object;
  report?: object;
};

function setup({
  learners = [ADULT],
  activeId = 'a',
  root = { data: ROOT, error: null },
  note = null,
  inFlight = false,
  partial = '',
  explain = {},
  report = {},
}: Setup = {}) {
  (useMe as jest.Mock).mockReturnValue({ data: { learners } });
  (useActiveLearnerId as jest.Mock).mockReturnValue(activeId);
  (useWordRoot as jest.Mock).mockReturnValue(root);
  (useExplainedNote as jest.Mock).mockReturnValue(note);
  (useIsExplaining as jest.Mock).mockReturnValue(inFlight);
  (useExplainPartial as jest.Mock).mockReturnValue(partial);
  (useExplainWord as jest.Mock).mockReturnValue({
    mutate: explainMutate,
    isPending: false,
    isSuccess: false,
    error: null,
    data: undefined,
    ...explain,
  });
  (useReportExplanation as jest.Mock).mockReturnValue({
    mutate: reportMutate,
    isPending: false,
    isSuccess: false,
    isError: false,
    ...report,
  });
}

const show = () => render(<WordExplainSection location="1:2:1" />);

beforeEach(() => {
  jest.clearAllMocks();
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
});
afterEach(() => announce.mockRestore());

describe('WordExplainSection', () => {
  it('opens with the explain button, and asks the server only on a tap', async () => {
    setup();
    await show();
    expect(useExplainedNote).toHaveBeenCalledWith('1:2:1');
    expect(screen.getByRole('header', { name: copy.explainHeading })).toBeTruthy();
    expect(explainMutate).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: copy.explainWord }));
    expect(explainMutate).toHaveBeenCalledTimes(1);
    expect(announce).not.toHaveBeenCalled();
  });

  it('shows the note an earlier tap brought back, with its label and no button', async () => {
    setup({ note: NOTE });
    await show();
    expect(screen.getByText(NOTE.text)).toBeTruthy();
    expect(screen.getByText(copy.explainSource)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.explainWord })).toBeNull();
  });

  it('announces the note when it arrives after a tap', async () => {
    setup({ explain: { isPending: true } });
    const view = await show();
    setup({ note: NOTE, explain: { isSuccess: true, data: NOTE } });
    await view.rerender(<WordExplainSection location="1:2:1" />);
    expect(screen.getByText(NOTE.text)).toBeTruthy();
    expect(announce).toHaveBeenCalledWith(NOTE.text);
  });

  it('says it is working while the note is made, and the button is busy', async () => {
    setup({ explain: { isPending: true } });
    await show();
    const button = screen.getByRole('button', { name: copy.explaining });
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
  });

  it('shows the text as the model writes it, instead of the button', async () => {
    setup({ partial: 'The root حمد is about praise.', explain: { isPending: true } });
    await show();
    expect(screen.getByText('The root حمد is about praise.')).toBeTruthy();
    expect(screen.getByText(copy.explainWriting)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.explaining })).toBeNull();
  });

  it('a reopened sheet stays busy while the earlier request is in flight, then shows its note', async () => {
    setup({ inFlight: true });
    const view = await show();
    const button = screen.getByRole('button', { name: copy.explaining });
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    await fireEvent.press(button);
    expect(explainMutate).not.toHaveBeenCalled();

    setup({ note: NOTE });
    await view.rerender(<WordExplainSection location="1:2:1" />);
    expect(screen.getByText(NOTE.text)).toBeTruthy();
    expect(announce).toHaveBeenCalledWith(NOTE.text);
  });

  it('explains the daily limit, and announces it', async () => {
    setup();
    const view = await show();
    setup({ explain: { error: new ApiError(429, 'explain_limit', 'server text') } });
    await view.rerender(<WordExplainSection location="1:2:1" />);
    expect(screen.getByRole('alert')).toHaveTextContent(copy.explainLimit);
    expect(screen.getByRole('button', { name: copy.explainWord })).toBeTruthy();
    expect(announce).toHaveBeenCalledWith(copy.explainLimit);
  });

  it('says when a note could not be made, and lets the user try again', async () => {
    setup({ explain: { error: new ApiError(502, 'explain_failed', 'x') } });
    await show();
    expect(screen.getByRole('alert')).toHaveTextContent(copy.explainFailed);
    await fireEvent.press(screen.getByRole('button', { name: copy.explainWord }));
    expect(explainMutate).toHaveBeenCalled();
  });

  it('shows the offline message when the phone cannot reach Jariya', async () => {
    setup({ explain: { error: new ApiError(0, 'offline', 'Offline message') } });
    await show();
    expect(screen.getByRole('alert')).toHaveTextContent('Offline message');
  });

  it('reports a note, then thanks the user and announces it', async () => {
    setup({ note: NOTE });
    const view = await show();
    await fireEvent.press(screen.getByRole('button', { name: copy.explainReport }));
    expect(reportMutate).toHaveBeenCalledTimes(1);

    setup({ note: NOTE, report: { isSuccess: true } });
    await view.rerender(<WordExplainSection location="1:2:1" />);
    expect(screen.getByText(copy.explainReported)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.explainReport })).toBeNull();
    expect(announce).toHaveBeenCalledWith(copy.explainReported);
  });

  it('says when a report could not be sent, and announces it', async () => {
    setup({ note: NOTE });
    const view = await show();
    setup({ note: NOTE, report: { isError: true } });
    await view.rerender(<WordExplainSection location="1:2:1" />);
    expect(screen.getByRole('alert')).toHaveTextContent(copy.explainReportFailed);
    expect(announce).toHaveBeenCalledWith(copy.explainReportFailed);
  });

  describe('is hidden', () => {
    const hidden = async (opts: Setup) => {
      setup(opts);
      await show();
      expect(screen.queryByText(copy.explainHeading)).toBeNull();
      expect(screen.queryByText(copy.explainWord)).toBeNull();
    };

    it('when the server has no AI key', () =>
      hidden({ explain: { error: new ApiError(503, 'explain_not_configured') } }));
    it('when the word cannot be explained', () =>
      hidden({ explain: { error: new ApiError(404, 'not_explainable') } }));
    it('when the word has no dictionary form', () =>
      hidden({ root: { data: { ...ROOT, lemma: null }, error: null } }));
    it('when roots are not imported', () =>
      hidden({ root: { data: undefined, error: new ApiError(503, 'roots_unavailable') } }));
    it('when the root has not loaded', () => hidden({ root: { data: undefined, error: null } }));
    it('when there is no active learner', () => hidden({ activeId: null }));
    it('when the active learner is in child mode', () =>
      hidden({ learners: [ADULT, CHILD], activeId: 'c', note: NOTE }));
  });
});
