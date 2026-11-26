import { formatMessage } from './format';
import type { MessageKey } from './generated/catalog';

/** Interface text for `key`. Task 4 makes this follow the chosen Interface Language. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  return formatMessage('en', key, params);
}
