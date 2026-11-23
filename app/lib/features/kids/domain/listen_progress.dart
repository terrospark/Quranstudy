import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';

const kidsListenGoal = 3;

typedef ListenProgress = ({String day, int count});

/// How many times today's surah finished playing (in memory, resets each day).
class KidsListenProgress extends Notifier<ListenProgress> {
  @override
  ListenProgress build() {
    ref.listen(audioControllerProvider, (prev, next) {
      final finished =
          prev != null &&
          prev.status == AudioStatus.playing &&
          next.status == AudioStatus.idle &&
          next.errorMessage == null &&
          prev.chapter != null &&
          prev.chapter == next.chapter;
      if (finished) _record();
    });
    return (day: _today(), count: 0);
  }

  String _today() {
    final d = ref.read(clockProvider)();
    return '${d.year}-${d.month}-${d.day}';
  }

  /// Dots filled today (0 when the saved count is from an earlier day).
  int get today => state.day == _today() ? state.count : 0;

  void _record() {
    final n = today;
    state = (day: _today(), count: n >= kidsListenGoal ? kidsListenGoal : n + 1);
  }
}

final kidsListenProgressProvider = NotifierProvider<KidsListenProgress, ListenProgress>(
  KidsListenProgress.new,
);
