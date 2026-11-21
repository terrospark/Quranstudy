import React from 'react';
import { render } from '@testing-library/react-native';
import { FpsOverlay } from '../FpsOverlay';

describe('FpsOverlay', () => {
  it('renders fps overlay in dev environment', async () => {
    const { getByTestId, getByText } = await render(<FpsOverlay />);
    expect(getByTestId('fps-overlay')).toBeTruthy();
    expect(getByText(/fps/i)).toBeTruthy();
  });
});
