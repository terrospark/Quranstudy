// Safe access to the local "JariyaWidgets" module (modules/jariya-widgets), which hands the
// home-screen widgets what to draw. Builds made before it, Expo Go, web and jest do not have it:
// there every call does nothing.
import { requireOptionalNativeModule } from 'expo-modules-core';

/** Each part is kept on its own, so one can change while another is not known yet. */
export type WidgetPart = 'look' | 'prayer' | 'adhkar' | 'portion';

interface JariyaWidgetsModule {
  /** Saves each part's JSON where the widgets read it, then asks the system to redraw them. */
  update(parts: Record<string, string>): void;
}

let native: JariyaWidgetsModule | null | undefined;

function widgetsModule(): JariyaWidgetsModule | null {
  if (native === undefined) {
    try {
      native = requireOptionalNativeModule<JariyaWidgetsModule>('JariyaWidgets');
    } catch {
      native = null;
    }
  }
  return native ?? null;
}

export const hasWidgets = (): boolean => widgetsModule() !== null;

const sent = new Map<string, string>();

/** Sends the parts that changed since the last call. Never throws: a widget must not break the app. */
export function publishWidgets(parts: Partial<Record<WidgetPart, unknown>>): void {
  const module = widgetsModule();
  if (!module) return;
  const changed: Record<string, string> = {};
  for (const [part, value] of Object.entries(parts)) {
    if (value == null) continue;
    const json = JSON.stringify(value);
    if (sent.get(part) !== json) changed[part] = json;
  }
  if (Object.keys(changed).length === 0) return;
  try {
    module.update(changed);
    for (const [part, json] of Object.entries(changed)) sent.set(part, json);
  } catch (error) {
    if (__DEV__) console.warn('Could not update the widgets', error);
  }
}

export function resetWidgetsForTests(): void {
  native = undefined;
  sent.clear();
}
