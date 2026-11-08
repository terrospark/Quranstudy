import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/providers.dart';

const _prefsKey = 'noor.effects';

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

/// Effects are off under reduced motion or after a slow-device decision.
/// Kept for existing callers; glass uses `glassOn` (jariya/glass.dart).
bool effectsOn(BuildContext context, WidgetRef ref) =>
    !MediaQuery.disableAnimationsOf(context) && ref.watch(effectsEnabledProvider);
