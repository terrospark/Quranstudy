import type { TextInputProps } from 'react-native';

/**
 * Spread after a PIN field's own props. Phones: nothing changes. Browser: pinField.web.ts.
 */
export const pinFieldProps: Pick<TextInputProps, 'secureTextEntry' | 'autoComplete'> = {};
