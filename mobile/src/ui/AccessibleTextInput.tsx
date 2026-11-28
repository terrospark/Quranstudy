import { forwardRef, type ComponentRef } from 'react';
import { TextInput as NativeTextInput, type TextInputProps } from 'react-native';
import { useResolvedFontStyle } from './AccessibleText';

/** A TextInput whose font family resolves the same way AccessibleText's does. */
export const AccessibleTextInput = forwardRef<ComponentRef<typeof NativeTextInput>, TextInputProps>(function AccessibleTextInput({ style, ...props }, ref) {
  return <NativeTextInput {...props} ref={ref} style={useResolvedFontStyle(style, props.value ?? props.defaultValue)} />;
});
