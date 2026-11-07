import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/network/response_cache.dart';
import 'package:jariya/core/providers.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  final cacheDir = await getApplicationCacheDirectory();
  final cache = FileResponseCache(Directory('${cacheDir.path}/content'));
  // Content older than 7 days is deleted at every start (QF Developer Terms).
  await cache.purgeExpired();

  runApp(
    ProviderScope(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        responseCacheProvider.overrideWithValue(cache),
      ],
      child: const JariyaApp(),
    ),
  );
}
