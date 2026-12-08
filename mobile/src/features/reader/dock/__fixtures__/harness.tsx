import type { ReactElement } from 'react';
import { render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useThemeSettings } from '../../../../theme/settings';

export const SCHEMES = ['light', 'dark'] as const;

/** Renders inside the app's safe-area frame with the saved appearance forced to one scheme. */
export async function draw(ui: ReactElement, scheme: (typeof SCHEMES)[number], width = 390) {
  useThemeSettings.setState({ appearance: scheme });
  return render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width, height: 844 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } }}
    >
      {ui}
    </SafeAreaProvider>,
  );
}
