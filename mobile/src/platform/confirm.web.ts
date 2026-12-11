import type { ConfirmOptions } from './confirm';

export type { ConfirmOptions } from './confirm';

const ask = (text: string): boolean => (typeof window === 'undefined' ? false : window.confirm(text));

/**
 * Browser: react-native-web's Alert shows nothing, so a confirm there silently did nothing.
 * Uses the browser's own OK/Cancel dialog; its buttons can't be relabelled, so the action
 * is named in the question.
 */
export function confirmAction(o: ConfirmOptions, confirmFn: (text: string) => boolean = ask): void {
  const text = [o.title, o.body].filter(Boolean).join('\n\n');
  if (confirmFn(text)) o.onConfirm();
  else o.onCancel?.();
}
