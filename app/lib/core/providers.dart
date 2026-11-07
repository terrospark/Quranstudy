import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/config/app_config.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/core/network/response_cache.dart';
import 'package:shared_preferences/shared_preferences.dart';

final appConfigProvider = Provider<AppConfig>(
  (_) => AppConfig.fromEnvironment(),
);

/// Overridden in main() with a file-backed cache.
final responseCacheProvider = Provider<ResponseCache>(
  (_) => MemoryResponseCache(),
);

/// Overridden in main() after SharedPreferences has loaded.
final sharedPreferencesProvider = Provider<SharedPreferences>(
  (_) =>
      throw UnimplementedError('sharedPreferencesProvider must be overridden'),
);

/// Supplies the current access token. Overridden once auth is configured (M4).
final accessTokenProvider = Provider<Future<String?> Function()>(
  (_) =>
      () async => null,
);

final apiClientProvider = Provider<ApiClient>((ref) {
  final config = ref.watch(appConfigProvider);
  final dio = Dio(
    BaseOptions(
      baseUrl: config.apiBaseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 20),
    ),
  );
  return ApiClient(
    dio: dio,
    cache: ref.watch(responseCacheProvider),
    accessToken: ref.watch(accessTokenProvider),
  );
});
