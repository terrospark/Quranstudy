import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:jariya/core/network/api_client.dart';

/// Riverpod retries failed providers by default and shows "loading" meanwhile, so a
/// permanent error (e.g. HTTP 503) would look like an endless spinner. We only retry
/// plain network failures, twice, and show everything else immediately with "Try again".
Duration? jariyaRetry(int retryCount, Object error) {
  if (retryCount >= 2) return null;
  if (error is ApiException && error.statusCode == null) {
    return Duration(seconds: 1 << retryCount);
  }
  return null;
}

/// The app's root ProviderScope (used by main() and tests).
ProviderScope jariyaScope({required Widget child, List<Override> overrides = const []}) =>
    ProviderScope(overrides: overrides, retry: jariyaRetry, child: child);
