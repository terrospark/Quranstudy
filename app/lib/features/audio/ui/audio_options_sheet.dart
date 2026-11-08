import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';

const _repeatChoices = [1, 3, 5, 10, 0];
const _speedChoices = [0.5, 0.75, 1.0, 1.25];

Future<void> showAudioOptions(BuildContext context) => showModalBottomSheet<void>(
  useRootNavigator: true,
  context: context,
  showDragHandle: true,
  isScrollControlled: true,
  backgroundColor: context.jariya.surface,
  builder: (_) => const AudioOptionsSheet(),
);

String _speedLabel(double v) => v == 1.0 ? '1.0x' : '${v}x';

/// Repeat each ayah, loop the range and playback speed.
class AudioOptionsSheet extends ConsumerWidget {
  const AudioOptionsSheet({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(audioControllerProvider);
    final ctrl = ref.read(audioControllerProvider.notifier);
    final plan = s.plan;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            const SectionLabel('Repeat each ayah'),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final n in _repeatChoices)
                  NoorChip(
                    label: n == 0 ? '∞' : '×$n',
                    selected: plan?.repeatEach == n,
                    onTap: () => ctrl.configure(repeatEach: n),
                  ),
              ],
            ),
            const SizedBox(height: 24),
            const SectionLabel('Range'),
            const SizedBox(height: 12),
            NoorChip(
              label: 'Loop range',
              icon: Icons.all_inclusive,
              selected: plan?.loopRange ?? false,
              onTap: () => ctrl.configure(loopRange: !(plan?.loopRange ?? false)),
            ),
            const SizedBox(height: 24),
            const SectionLabel('Speed'),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final v in _speedChoices)
                  NoorChip(
                    label: _speedLabel(v),
                    selected: s.speed == v,
                    onTap: () => ctrl.setSpeed(v),
                  ),
              ],
            ),
            const SizedBox(height: 24),
            NoorButton(
              label: 'Stop recitation',
              kind: NoorButtonKind.secondary,
              icon: Icons.stop,
              onPressed: plan == null
                  ? null
                  : () async {
                      Navigator.of(context).pop();
                      await ctrl.stop();
                    },
            ),
          ],
        ),
      ),
    );
  }
}
