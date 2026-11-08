import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/jariya/theme_settings.dart';
import 'package:jariya/core/noor/effects.dart';
import 'package:jariya/core/noor/noor_theme.dart';
import 'package:jariya/core/router/app_router.dart';

class JariyaApp extends ConsumerStatefulWidget {
  const JariyaApp({super.key});

  @override
  ConsumerState<JariyaApp> createState() => _JariyaAppState();
}

class _JariyaAppState extends ConsumerState<JariyaApp> {
  static const _sampleSize = 60;
  final _sample = <Duration>[];
  bool _sampling = false;

  @override
  void initState() {
    super.initState();
    // Measure the first frames once per device; the result is persisted.
    if (ref.read(effectsEnabledProvider.notifier).needsSample) {
      _sampling = true;
      SchedulerBinding.instance.addTimingsCallback(_onTimings);
    }
  }

  void _onTimings(List<FrameTiming> timings) {
    if (!_sampling) return;
    for (final t in timings) {
      if (_sample.length < _sampleSize) _sample.add(t.totalSpan);
    }
    if (_sample.length >= _sampleSize) {
      _stopSampling();
      ref.read(effectsEnabledProvider.notifier).reportFrameTimes(_sample);
    }
  }

  void _stopSampling() {
    _sampling = false;
    SchedulerBinding.instance.removeTimingsCallback(_onTimings);
  }

  @override
  void dispose() {
    if (_sampling) _stopSampling();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final effects = ref.watch(effectsEnabledProvider);
    final settings = ref.watch(themeSettingsProvider);
    // The legacy NoorTheme extension rides along until the screens migrate.
    ThemeData variant(Brightness b) {
      final base = buildJariyaTheme(
        jariyaPalette(settings.family, b).copyWith(effects: !settings.reduceGlass),
      );
      return base.copyWith(
        extensions: [...base.extensions.values, NoorTheme(effects: effects)],
      );
    }

    return MaterialApp.router(
      title: 'Jariya',
      theme: variant(Brightness.light),
      darkTheme: variant(Brightness.dark),
      themeMode: settings.appearance.themeMode,
      routerConfig: ref.watch(appRouterProvider),
      debugShowCheckedModeBanner: false,
      builder: (context, child) {
        // Reduced motion also switches effects off, without touching the saved decision.
        final reduced = MediaQuery.disableAnimationsOf(context);
        if (!reduced || !effects) return child!;
        final theme = Theme.of(context);
        return Theme(
          data: theme.copyWith(
            extensions: [
              theme.extension<JariyaTheme>()!.copyWith(effects: false),
              const NoorTheme(effects: false),
            ],
          ),
          child: child!,
        );
      },
    );
  }
}
