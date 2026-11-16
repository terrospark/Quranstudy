export interface Config {
  apiBaseUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  /** The web app, where new families create their account for now. */
  webUrl: string;
}

export const config: Config = {
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://192.168.68.164:3001',
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://192.168.68.164:54321',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  webUrl: process.env.EXPO_PUBLIC_WEB_URL ?? 'http://192.168.68.164:8081',
};
