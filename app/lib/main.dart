import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/config/app_config.dart';
import 'package:jariya/core/network/response_cache.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  LicenseRegistry.addLicense(() async* {
    final text = await rootBundle.loadString('assets/fonts/AmiriQuran-OFL.txt');
    yield LicenseEntryWithLineBreaks(['Amiri Quran font'], text);
  });
  for (final (name, file) in const [
    ('Sora font', 'OFL-Sora.txt'),
    ('Inter font', 'OFL-Inter.txt'),
    ('Noto Kufi Arabic font', 'OFL-NotoKufiArabic.txt'),
  ]) {
    LicenseRegistry.addLicense(() async* {
      final text = await rootBundle.loadString('assets/fonts/$file');
      yield LicenseEntryWithLineBreaks([name], text);
    });
  }
  final config = AppConfig.fromEnvironment();
  final prefs = await SharedPreferences.getInstance();
  // Web has no cache directory, so it keeps responses in memory.
  final ResponseCache cache;
  if (kIsWeb) {
    cache = MemoryResponseCache();
  } else {
    final cacheDir = await getApplicationCacheDirectory();
    cache = FileResponseCache(Directory('${cacheDir.path}/content'));
  }
  // Content older than 7 days is deleted at every start (QF Developer Terms).
  await cache.purgeExpired();

  final overrides = <Override>[
    sharedPreferencesProvider.overrideWithValue(prefs),
    responseCacheProvider.overrideWithValue(cache),
  ];

  if (config.hasSupabase) {
    // Supabase is used for sign-in only; all data goes through the Jariya API.
    await Supabase.initialize(url: config.supabaseUrl, publishableKey: config.supabaseAnonKey);
    final auth = SupabaseAuthService(Supabase.instance.client);
    overrides.addAll([
      authServiceProvider.overrideWithValue(auth),
      accessTokenProvider.overrideWithValue(auth.accessToken),
    ]);
  }

  runApp(jariyaScope(overrides: overrides, child: const JariyaApp()));
}
