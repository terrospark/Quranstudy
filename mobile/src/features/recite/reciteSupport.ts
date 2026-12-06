import { Platform } from 'react-native';
import { hasReciteEngine, prepareRecite } from '../../native/jariyaRecite';

export type ReciteSupport = 'ready' | 'unavailable';

/**
 * Whether this phone can follow recitation: an iOS build with Jariya's own listener whose model loads. The
 * model runs on the device, so audio never leaves it. Android has no listener yet. Anything short of a clear
 * yes keeps recitation off.
 */
export async function reciteSupport(): Promise<ReciteSupport> {
  try {
    if (Platform.OS !== 'ios' || !hasReciteEngine()) return 'unavailable';
    return (await prepareRecite()) ? 'ready' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}
