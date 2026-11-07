import 'package:dio/dio.dart';
import 'package:jariya/core/network/response_cache.dart';

class ApiException implements Exception {
  ApiException(this.statusCode, this.code, this.message);
  final int? statusCode;
  final String code;
  final String message;
  @override
  String toString() => 'ApiException($statusCode, $code): $message';
}

/// Talks to the Jariya server only. The app never calls Quran Foundation directly.
class ApiClient {
  ApiClient({required this._dio, required this.cache, this.accessToken});

  final Dio _dio;
  final ResponseCache cache;

  /// Supplies the signed-in user's Supabase access token, if any.
  final Future<String?> Function()? accessToken;

  static final _maxAge = RegExp(r'max-age=(\d+)');

  /// GET a cacheable public content resource.
  Future<Map<String, dynamic>> getContent(
    String path, {
    Map<String, String> query = const {},
  }) async {
    final key = Uri(
      path: path,
      queryParameters: query.isEmpty ? null : query,
    ).toString();
    final hit = await cache.get(key);
    if (hit != null) return hit.body! as Map<String, dynamic>;

    final res = await _send(
      () => _dio.get<Map<String, dynamic>>(path, queryParameters: query),
    );
    final body = res.data ?? const <String, dynamic>{};
    final header = res.headers.value('cache-control') ?? '';
    final m = _maxAge.firstMatch(header);
    if (m != null) {
      await cache.put(key, body, Duration(seconds: int.parse(m.group(1)!)));
    }
    return body;
  }

  /// Authenticated JSON request for user data (never cached).
  Future<Object?> request(
    String method,
    String path, {
    Object? body,
    Map<String, String>? query,
  }) async {
    final token = await accessToken?.call();
    final res = await _send(
      () => _dio.request<Object?>(
        path,
        data: body,
        queryParameters: query,
        options: Options(
          method: method,
          headers: {if (token != null) 'Authorization': 'Bearer $token'},
        ),
      ),
    );
    return res.data;
  }

  Future<Response<T>> _send<T>(Future<Response<T>> Function() call) async {
    try {
      return await call();
    } on DioException catch (e) {
      final data = e.response?.data;
      final err = data is Map ? data['error'] : null;
      throw ApiException(
        e.response?.statusCode,
        err is Map ? '${err['code']}' : 'network_error',
        err is Map
            ? '${err['message']}'
            : 'Could not reach Jariya. Check your connection.',
      );
    }
  }
}
