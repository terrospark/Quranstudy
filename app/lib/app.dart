import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/jariya/theme_settings.dart';
import 'package:jariya/core/noor/effects.dart';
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
    // Measure frames once per device, after the opening (its first frames are not
    // typical); the result is persisted.
    if (ref.read(introDoneProvider)) {
      _startSampling();
    } else {
      ref.listenManual(introDoneProvider, (_, done) {
        if (done) _startSampling();
      });
    }
  }

  void _startSampling() {
    if (_sampling || !ref.read(effectsEnabledProvider.notifier).needsSample) return;
    _sampling = true;
    SchedulerBinding.instance.addTimingsCallback(_onTimings);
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
    final settings = ref.watch(themeSettingsProvider);
    ThemeData variant(Brightness b) => buildJariyaTheme(jariyaPalette(settings.family, b));

    return MaterialApp.router(
      title: 'Jariya',
      theme: variant(Brightness.light),
      darkTheme: variant(Brightness.dark),
      themeMode: settings.appearance.themeMode,
      routerConfig: ref.watch(appRouterProvider),
      debugShowCheckedModeBanner: false,
      scrollBehavior: const JariyaScrollBehavior(),
      // Effects gating (reduced motion, high contrast, Reduce glass, low-end) lives in
      // one place; the status and navigation bars follow the resolved theme.
      builder: (context, child) => JariyaEffectsGate(
        child: AnnotatedRegion<SystemUiOverlayStyle>(
          value: jariyaOverlayStyle(context.jariya),
          child: child!,
        ),
      ),
    );
  }
}

/// Bounce on Apple platforms, clamping elsewhere.
class JariyaScrollBehavior extends MaterialScrollBehavior {
  const JariyaScrollBehavior();

  @override
  ScrollPhysics getScrollPhysics(BuildContext context) => switch (getPlatform(context)) {
    TargetPlatform.iOS || TargetPlatform.macOS => const BouncingScrollPhysics(),
    _ => const ClampingScrollPhysics(),
  };
}
