import { loadAsync } from 'expo-font';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { create } from 'zustand';
import { readerSurface, useReaderSettings } from '../features/reader/readerSettings';
import { fonts } from '../theme/fonts';
import { mushafFonts, readerLink, type FontName } from '../theme/mushafFonts';
import { useJariya } from '../theme/theme';
import type { AppFonts } from './AppFonts';

export type { AppFonts } from './AppFonts';

/** The longest any screen is held for the fonts, as it was when they were all fetched at once. */
const LONGEST_HOLD_MS = 12_000;
/** Saved settings that cannot be read never report; open with everything rather than wait for them. */
const SETTINGS_WAIT_MS = 500;

const everyFont = Object.keys(fonts) as FontName[];
const useArrived = create<{ arrived: ReadonlySet<string>; first: boolean; all: boolean }>()(() => ({ arrived: new Set(), first: false, all: false }));

/** Fetch these faces; a failed one counts as settled, so a screen is never held for good. */
async function fetchFonts(names: readonly FontName[]): Promise<void> {
  await Promise.all(names.map((name) => loadAsync({ [name]: fonts[name] }).catch(() => undefined)));
  useArrived.setState((s) => ({ arrived: new Set([...s.arrived, ...names]) }));
}

function savedSettings(): Promise<void> {
  if (useReaderSettings.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, SETTINGS_WAIT_MS);
    const off = useReaderSettings.persist.onFinishHydration(() => {
      clearTimeout(timer);
      off();
      resolve();
    });
  });
}

/** A link straight into the paged Mushaf fetches that page's faces first and the others after them. */
async function start(): Promise<void> {
  const link = readerLink(window.location.pathname, window.location.search);
  if (link) await savedSettings();
  const settings = useReaderSettings.getState();
  if (link && readerSurface(settings) === 'pages') {
    await fetchFonts(mushafFonts(settings.script, link.print));
    useArrived.setState({ first: true });
  }
  await fetchFonts(everyFont.filter((name) => !useArrived.getState().arrived.has(name)));
  useArrived.setState({ first: true, all: true });
}

let started = false;

export function useAppFonts(): AppFonts {
  const first = useArrived((s) => s.first);
  const all = useArrived((s) => s.all);
  useEffect(() => {
    if (started) return;
    started = true;
    void start();
    setTimeout(() => useArrived.setState({ first: true, all: true }), LONGEST_HOLD_MS);
  }, []);
  return { first, all };
}

/**
 * Holds a screen until its faces are in: the paged Mushaf for its own, every other screen for all of
 * them. If the reader changes to a face still on its way, the page stays mounted under a blank cover.
 */
export function HoldForFonts({ name, print, children }: { name: string; print?: string; children: ReactNode }) {
  const j = useJariya();
  const { arrived, all } = useArrived();
  const surface = useReaderSettings(readerSurface);
  const script = useReaderSettings((s) => s.script);
  const ready = all || (name === 'reader/[chapter]' && surface === 'pages' && mushafFonts(script, print).every((f) => arrived.has(f)));
  const [shown, setShown] = useState(false);
  if (ready && !shown) setShown(true);
  return (
    <>
      {ready || shown ? children : null}
      {ready ? null : <View testID="font-hold" style={[StyleSheet.absoluteFill, { backgroundColor: j.bg }]} />}
    </>
  );
}
