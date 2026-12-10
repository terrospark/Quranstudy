import type { ReactNode } from 'react';

/** Phones and tablets use the full window: nothing to do. The browser copy is WebColumn.web.tsx. */
export function WebColumn({ children }: { children: ReactNode }) {
  return children;
}

/** Points the page's `<html lang dir>` at the Interface Language. Browser only. */
export function useDocumentLanguage(_code: string): void {}
