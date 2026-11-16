import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useLayout } from './useLayout';

type Props = { children?: React.ReactNode; style?: StyleProp<ViewStyle>; wide?: boolean };

export function Column({ children, style, wide }: Props) {
  const { columnWidth, margin, width } = useLayout();
  const w = wide ? width - 2 * margin : columnWidth;
  return <View style={[{ width: w, alignSelf: 'center' }, style]}>{children}</View>;
}
