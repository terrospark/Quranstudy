/// Build-time configuration, passed with `--dart-define` (see app/README.md).
///
/// Only public values belong here. All secrets live on the Jariya server.
class AppConfig {
  const AppConfig({
    required this.apiBaseUrl,
    required this.supabaseUrl,
    required this.supabaseAnonKey,
    required this.foundationWebsiteUrl,
  });

  factory AppConfig.fromEnvironment() => const AppConfig(
    apiBaseUrl: String.fromEnvironment(
      'JARIYA_API_BASE_URL',
      defaultValue: 'http://10.0.2.2:3000',
    ),
    supabaseUrl: String.fromEnvironment('SUPABASE_URL'),
    supabaseAnonKey: String.fromEnvironment('SUPABASE_ANON_KEY'),
    foundationWebsiteUrl: String.fromEnvironment(
      'FOUNDATION_WEBSITE_URL',
      defaultValue: 'https://example.org',
    ),
  );

  final String apiBaseUrl;
  final String supabaseUrl;
  final String supabaseAnonKey;
  final String foundationWebsiteUrl;

  bool get hasSupabase => supabaseUrl.isNotEmpty && supabaseAnonKey.isNotEmpty;
}
