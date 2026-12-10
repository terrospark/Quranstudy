import type { TextInputProps } from 'react-native';

/**
 * Browser PIN fields. A `type=password` box next to a username makes Chrome and Safari offer to
 * save "username + PIN" and fill it in for the next person at a shared computer. So the box is a
 * plain numeric field with autocomplete off; the digits are hidden by CSS instead
 * (`-webkit-text-security` in public/index.html).
 */
export const pinFieldProps: Pick<TextInputProps, 'secureTextEntry' | 'autoComplete'> = {
  secureTextEntry: false,
  autoComplete: 'off',
};
