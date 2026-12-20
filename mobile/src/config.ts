import Constants from 'expo-constants';

export interface Config {
  apiBaseUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  /** The web app, where new families create their account for now. */
  webUrl: string;
  /** Quran Lock UI and background sync. Off until a development build with the native module exists. */
  quranLockEnabled: boolean;
  /** Quran Lock on a child's iPhone, set up by the Parent (ADR 0027). Also shows the Family area. */
  quranLockChildEnabled: boolean;
  /** The hidden "Device checks" screen for testers of the child lock (ADR 0027). Test builds only. */
  quranLockSpikeEnabled: boolean;
}

/**
 * In Expo Go / dev client, automatically align private LAN URLs with Metro's live `hostUri`
 * so Wi-Fi DHCP address renewals never leave the app pointing at a stale LAN IP.
 */
function alignWithMetroHost(rawUrl: string): string {
  const rawHost =
    typeof __DEV__ !== 'undefined' && __DEV__
      ? (Constants.expoConfig?.hostUri ??
          (Constants.expoGoConfig as { debuggerHost?: string } | null)?.debuggerHost)
      : undefined;
  const metroHost = rawHost?.split(':')[0]?.trim();
  if (!metroHost || !/^\d{1,3}(\.\d{1,3}){3}$/.test(metroHost)) return rawUrl;
  return rawUrl.replace(
    /^http:\/\/(?:192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?/,
    (_match, port: string | undefined) => `http://${metroHost}${port ?? ''}`,
  );
}

export const config: Config = {
  apiBaseUrl: alignWithMetroHost(process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://192.168.68.120:3000'),
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://192.168.68.120:54321',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  webUrl: alignWithMetroHost(process.env.EXPO_PUBLIC_WEB_URL ?? 'http://192.168.68.120:8081'),
  quranLockEnabled: process.env.EXPO_PUBLIC_QURAN_LOCK === '1',
  quranLockChildEnabled: process.env.EXPO_PUBLIC_QURAN_LOCK_CHILD === '1',
  quranLockSpikeEnabled: process.env.EXPO_PUBLIC_QURAN_LOCK_SPIKE === '1',
};
