import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/features/account/data/account_repository.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/reader/data/content_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fakes.dart';

/// Standard provider overrides for widget tests: no network, no real audio.
Future<List<Override>> testOverrides({
  Map<String, Object> prefs = const {},
  ContentRepository? content,
  AuthService? auth,
  AccountRepository? accounts,
  List<Override> extra = const [],
}) async {
  SharedPreferences.setMockInitialValues(prefs);
  final p = await SharedPreferences.getInstance();
  return [
    sharedPreferencesProvider.overrideWithValue(p),
    contentRepositoryProvider.overrideWithValue(content ?? FakeContentRepository()),
    ayahAudioEngineProvider.overrideWithValue(FakeAudioEngine()),
    wordAudioEngineProvider.overrideWithValue(FakeAudioEngine()),
    authServiceProvider.overrideWithValue(auth ?? FakeAuthService()),
    accountRepositoryProvider.overrideWithValue(accounts ?? FakeAccountRepository()),
    ...extra,
  ];
}

Widget wrap(Widget child, List<Override> overrides) => ProviderScope(
  overrides: overrides,
  child: MaterialApp(home: child),
);
