export interface Config {
  apiBaseUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  /** The web app, where new families create their account for now. */
  webUrl: string;
  /** Quran Lock UI and background sync. Off until a development build with the native module exists. */
  quranLockEnabled: boolean;
}

export const config: Config = {
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://192.168.68.164:3001',
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://192.168.68.164:54321',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  webUrl: process.env.EXPO_PUBLIC_WEB_URL ?? 'http://192.168.68.164:8081',
  quranLockEnabled: process.env.EXPO_PUBLIC_QURAN_LOCK === '1',
};
