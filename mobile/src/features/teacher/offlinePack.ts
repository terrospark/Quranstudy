/**
 * Offline Focus Track Pack manager (ADR 0007).
 *
 * Caches CC-BY-4.0 MAQAM morphology packs from /v1/teacher/pack/:trackId locally
 * alongside QF Content Sync freshness tracking (7-day re-sync window).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../../api/client';

export const QF_SYNC_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const KEY_PREFIX = 'jariya.teacher.pack.v1.';

export interface CachedFocusPack {
  trackId: string;
  attribution: string;
  license: 'CC-BY-4.0';
  chapters: number[];
  syncedAt: string;
  wordCount: number;
  words: Array<{
    location: string;
    chapter: number;
    verse: number;
    position: number;
    root: string | null;
    lemma: string | null;
    pos: string;
    form_label: string;
    gloss: string | null;
    wazn: string | null;
    verb_form: string | null;
    clitics: Array<{ slot: string; tag: string; arabic: string }>;
  }>;
}

export function isPackFresh(syncedAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!syncedAt) return false;
  const ts = Date.parse(syncedAt);
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts <= QF_SYNC_MAX_AGE_MS;
}

export async function loadCachedFocusPack(trackId: string): Promise<CachedFocusPack | null> {
  const raw = await AsyncStorage.getItem(`${KEY_PREFIX}${trackId}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CachedFocusPack;
  } catch {
    return null;
  }
}

export async function downloadFocusPack(trackId: string): Promise<CachedFocusPack> {
  const res = await api<{
    trackId: string;
    attribution: string;
    license: 'CC-BY-4.0';
    chapters: number[];
    words: CachedFocusPack['words'];
  }>(`/v1/teacher/pack/${encodeURIComponent(trackId)}`);
  const pack: CachedFocusPack = {
    ...res,
    syncedAt: new Date().toISOString(),
    wordCount: res.words.length,
  };
  await AsyncStorage.setItem(`${KEY_PREFIX}${trackId}`, JSON.stringify(pack));
  return pack;
}
