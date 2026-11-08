import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/providers.dart';

// v2: decisions saved by builds that blurred live on the web were made under a much
// heavier load, so they are ignored and the device is sampled once more.
const _prefsKey = 'jariya.effects.v2';

/// Whether glass/glow effects are enabled. Starts on; a one-off frame-time
/// sample may turn it off for good on slow devices (persisted).
final effectsEnabledProvider = NotifierProvider<EffectsNotifier, bool>(EffectsNotifier.new);

class EffectsNotifier extends Notifier<bool> {
  @override
  bool build() => ref.watch(sharedPreferencesProvider).getBool(_prefsKey) ?? true;

  /// True when no decision has been persisted yet, so a sample is wanted.
  bool get needsSample => ref.read(sharedPreferencesProvider).getBool(_prefsKey) == null;

  /// Decides from the p90 of [sample]; slower than 20 ms turns effects off.
  void reportFrameTimes(List<Duration> sample) {
    if (sample.isEmpty) return;
    final sorted = [...sample]..sort();
    final p90 = sorted[((sorted.length * 0.9).ceil() - 1).clamp(0, sorted.length - 1)];
    final on = p90 <= const Duration(milliseconds: 20);
    unawaited(ref.read(sharedPreferencesProvider).setBool(_prefsKey, on));
    state = on;
  }
}
