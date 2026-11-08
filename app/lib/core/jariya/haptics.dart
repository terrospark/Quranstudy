import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// Semantic haptics; every method is a no-op on web.
abstract final class Haptics {
  static void select() {
    if (kIsWeb) return;
    unawaited(HapticFeedback.selectionClick());
  }

  static void tick() {
    if (kIsWeb) return;
    unawaited(HapticFeedback.lightImpact());
  }

  static void reveal() {
    if (kIsWeb) return;
    unawaited(HapticFeedback.lightImpact());
  }

  static void complete() {
    if (kIsWeb) return;
    unawaited(HapticFeedback.mediumImpact());
    unawaited(Future<void>.delayed(const Duration(milliseconds: 120), HapticFeedback.lightImpact));
  }

  static void refresh() {
    if (kIsWeb) return;
    unawaited(HapticFeedback.selectionClick());
  }

  static void warn() {
    if (kIsWeb) return;
    unawaited(HapticFeedback.heavyImpact());
  }
}
