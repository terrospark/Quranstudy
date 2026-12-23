import { hasReciteEngine, prepareRecite } from '../../native/jariyaRecite';

export type ReciteSupport = 'ready' | 'unavailable';

/**
 * Whether this phone can follow recitation: a build with Jariya's own listener whose model loads. The model
 * runs on the device, so audio never leaves it. Anything short of a clear yes (the web, an older build) keeps
 * recitation off.
 */
export async function reciteSupport(): Promise<ReciteSupport> {
  try {
    if (!hasReciteEngine()) return 'unavailable';
    return (await prepareRecite()) ? 'ready' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}
