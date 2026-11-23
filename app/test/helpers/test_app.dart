import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/account/data/account_repository.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/hifz/data/hifz_repository.dart';
import 'package:jariya/features/lessons/data/lesson_repository.dart';
import 'package:jariya/features/reader/data/content_repository.dart';
import 'package:jariya/features/today/data/reflection_repository.dart';
import 'package:jariya/features/daily_portion/data/reminders.dart';
import 'package:jariya/features/daily_portion/data/daily_portion_repository.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fakes.dart';

/// Standard provider overrides for widget tests: no network, no real audio.
Future<List<Override>> testOverrides({
  Map<String, Object> prefs = const {},
  ContentRepository? content,
  AuthService? auth,
  AccountRepository? accounts,
  DailyPortionRepository? dailyPortion,
  ReminderScheduler? reminders,
  HifzRepository? hifz,
  ReflectionRepository? reflection,
  LessonRepository? lessons,
  DateTime? now,
  FakeAudioEngine? ayahEngine,
  List<Override> extra = const [],
}) async {
  SharedPreferences.setMockInitialValues(prefs);
  final p = await SharedPreferences.getInstance();
  return [
    sharedPreferencesProvider.overrideWithValue(p),
    contentRepositoryProvider.overrideWithValue(content ?? FakeContentRepository()),
    ayahAudioEngineProvider.overrideWithValue(ayahEngine ?? FakeAudioEngine()),
    wordAudioEngineProvider.overrideWithValue(FakeAudioEngine()),
    authServiceProvider.overrideWithValue(auth ?? FakeAuthService()),
    accountRepositoryProvider.overrideWithValue(accounts ?? FakeAccountRepository()),
    dailyPortionRepositoryProvider.overrideWithValue(dailyPortion ?? FakeDailyPortionRepository()),
    reminderSchedulerProvider.overrideWithValue(reminders ?? FakeReminderScheduler()),
    deviceTimezoneProvider.overrideWithValue(() async => 'Africa/Lagos'),
    hifzRepositoryProvider.overrideWithValue(hifz ?? FakeHifzRepository()),
    reflectionRepositoryProvider.overrideWithValue(reflection ?? FakeReflectionRepository()),
    lessonRepositoryProvider.overrideWithValue(lessons ?? FakeLessonRepository()),
    clockProvider.overrideWithValue(() => now ?? DateTime(2026, 11, 7, 9)),
    ...extra,
  ];
}

Widget wrap(Widget child, List<Override> overrides) => jariyaScope(
  overrides: overrides,
  child: MaterialApp(
    theme: buildJariyaTheme(jariyaPalette(JariyaFamily.noor, Brightness.dark)),
    // The same effects gating the app applies (reduced motion, high contrast, ...).
    builder: (context, child) => JariyaEffectsGate(child: child!),
    home: child,
  ),
);
