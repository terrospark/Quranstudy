import { render, fireEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { palette } from '../../theme/palettes';
import { closeSheet, sheetPresentation } from '../sheetPresentation.web';

jest.mock('expo-router', () => ({ router: { canGoBack: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
const mocked = router as unknown as { canGoBack: jest.Mock; back: jest.Mock; replace: jest.Mock };

beforeEach(() => jest.clearAllMocks());

// In a browser a form sheet can't be swiped away, so without its own Close button the person
// is stuck on the page (seen on Daily Portion).
it('opens sheets as a page with a header on the web', async () => {
  const j = palette('lapis', false);
  const opts = sheetPresentation(j);
  expect(opts.headerShown).toBe(true);
  expect(opts.presentation).toBe('card');
  const { getByLabelText } = await render(opts.header());
  mocked.canGoBack.mockReturnValue(true);
  await fireEvent.press(getByLabelText('Close'));
  expect(mocked.back).toHaveBeenCalled();
});

it('goes home when the sheet was opened from a link with nothing behind it', () => {
  mocked.canGoBack.mockReturnValue(false);
  closeSheet();
  expect(mocked.replace).toHaveBeenCalledWith('/');
  expect(mocked.back).not.toHaveBeenCalled();
});
