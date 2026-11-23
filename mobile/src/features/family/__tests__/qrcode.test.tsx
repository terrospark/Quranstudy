import { render, screen } from '@testing-library/react-native';
import { QrCode } from '../QrCode';

it('renders a scannable code for a pairing link', async () => {
  await render(<QrCode value="jariya://pair?t=abcdefghijklmnopqrstuvwxyz" />);
  expect(screen.getByLabelText('QR code')).toBeTruthy();
});
