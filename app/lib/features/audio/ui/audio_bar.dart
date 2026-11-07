import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';

/// Mini player shown while recitation is active.
class AudioBar extends ConsumerWidget {
  const AudioBar({super.key});

  static const speeds = [0.5, 0.75, 1.0, 1.25];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(audioControllerProvider);
    final ctrl = ref.read(audioControllerProvider.notifier);
    if (s.status == AudioStatus.idle) return const SizedBox.shrink();
    if (s.status == AudioStatus.error) {
      return Material(
        color: Theme.of(context).colorScheme.errorContainer,
        child: ListTile(
          title: Text(s.errorMessage ?? 'Audio could not be played'),
          trailing: IconButton(
            icon: const Icon(Icons.close),
            onPressed: ctrl.stop,
          ),
        ),
      );
    }
    final plan = s.plan;
    final repeatLabel = plan == null
        ? ''
        : plan.repeatEach == 0
        ? '∞'
        : '×${plan.repeatEach}';

    return Material(
      elevation: 6,
      color: Theme.of(context).colorScheme.surfaceContainerHigh,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8),
          child: Row(
            children: [
              IconButton(
                tooltip: s.status == AudioStatus.playing ? 'Pause' : 'Play',
                icon: s.status == AudioStatus.loading
                    ? const SizedBox.square(
                        dimension: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : Icon(
                        s.status == AudioStatus.playing
                            ? Icons.pause
                            : Icons.play_arrow,
                      ),
                onPressed: s.status == AudioStatus.playing
                    ? ctrl.pause
                    : ctrl.resume,
              ),
              Expanded(
                child: Text(
                  s.currentVerseKey == null
                      ? 'Recitation'
                      : 'Ayah ${s.currentVerseKey}',
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              PopupMenuButton<int>(
                tooltip: 'Repeat each ayah',
                initialValue: plan?.repeatEach,
                onSelected: (n) => ctrl.configure(repeatEach: n),
                itemBuilder: (_) => [
                  for (final n in [1, 3, 5, 10, 0])
                    PopupMenuItem(
                      value: n,
                      child: Text(n == 0 ? 'Repeat forever' : 'Play ×$n'),
                    ),
                ],
                child: Padding(
                  padding: const EdgeInsets.all(8),
                  child: Row(
                    children: [
                      const Icon(Icons.repeat, size: 20),
                      Text(repeatLabel),
                    ],
                  ),
                ),
              ),
              IconButton(
                tooltip: 'Loop range',
                isSelected: plan?.loopRange ?? false,
                icon: const Icon(Icons.all_inclusive),
                onPressed: () =>
                    ctrl.configure(loopRange: !(plan?.loopRange ?? false)),
              ),
              PopupMenuButton<double>(
                tooltip: 'Speed',
                initialValue: s.speed,
                onSelected: ctrl.setSpeed,
                itemBuilder: (_) => [
                  for (final v in speeds)
                    PopupMenuItem(value: v, child: Text('${v}x')),
                ],
                child: Padding(
                  padding: const EdgeInsets.all(8),
                  child: Text('${s.speed}x'),
                ),
              ),
              IconButton(
                tooltip: 'Stop',
                icon: const Icon(Icons.stop),
                onPressed: ctrl.stop,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
