import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/hifz/domain/hifz_models.dart';
import 'package:jariya/features/hifz/domain/hifz_state.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/wird/domain/wird_controller.dart';

Future<void> showAyahActions(BuildContext context, Verse verse) => showModalBottomSheet<void>(
  useRootNavigator: true,
  context: context,
  showDragHandle: true,
  isScrollControlled: true,
  backgroundColor: context.jariya.surface,
  builder: (_) => AyahActionsSheet(verse: verse),
);

/// What can be done with one ayah: play, repeat, memorization, wird.
class AyahActionsSheet extends ConsumerWidget {
  const AyahActionsSheet({required this.verse, super.key});

  final Verse verse;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // null = not part of today's portion; otherwise whether it is done.
    final done = ref.watch(
      wirdControllerProvider.select((a) {
        final p = a.value?.portion;
        return p != null && p.contains(verse.verseKey) ? p.isDone(verse.verseKey) : null;
      }),
    );
    final isLearner = ref.watch(activeLearnerProvider) != null;
    final status =
        ref.watch(chapterHifzProvider(verse.chapter)).value?[verse.verseKey]?.status ??
        AyahStatus.newAyah;
    final audio = ref.read(audioControllerProvider.notifier);

    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(12, 0, 12, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
              child: Text(
                'Ayah ${verse.verseKey}',
                style: TextStyle(
                  fontFamily: NoorFonts.sora,
                  fontWeight: FontWeight.w600,
                  fontSize: 20,
                  color: context.jariya.ink,
                ),
              ),
            ),
            _Item(
              icon: Icons.play_arrow,
              label: 'Play from here',
              onTap: () {
                Navigator.of(context).pop();
                unawaited(audio.playChapter(verse.chapter, fromVerseKey: verse.verseKey));
              },
            ),
            _Item(
              icon: Icons.repeat_one,
              label: 'Repeat this ayah',
              onTap: () {
                Navigator.of(context).pop();
                unawaited(
                  audio.playChapter(
                    verse.chapter,
                    fromVerseKey: verse.verseKey,
                    toVerseKey: verse.verseKey,
                    repeatEach: 0,
                  ),
                );
              },
            ),
            if (isLearner)
              _Item(
                icon: switch (status) {
                  AyahStatus.newAyah => Icons.bookmark_border,
                  AyahStatus.learning => Icons.bookmark_added_outlined,
                  AyahStatus.memorized => Icons.bookmark_added,
                },
                label: 'Memorization: ${status.label}',
                onTap: () => unawaited(_setStatus(context, ref, verse, status.next)),
              ),
            if (done != null)
              _Item(
                icon: done ? Icons.check_circle : Icons.check_circle_outline,
                label: done ? 'Done' : 'Mark done',
                color: done ? context.jariya.accent : null,
                onTap: done ? null : () => markAyahDone(context, ref, verse.verseKey),
              ),
          ],
        ),
      ),
    );
  }
}

Future<void> _setStatus(BuildContext context, WidgetRef ref, Verse verse, AyahStatus next) async {
  final messenger = ScaffoldMessenger.of(context);
  try {
    await ref.read(chapterHifzProvider(verse.chapter).notifier).setStatus([verse], next);
  } on Object {
    messenger.showSnackBar(const SnackBar(content: Text('Could not save. Try again.')));
  }
}

/// Marks [verseKey] done in today's wird; a failure shows a snackbar.
Future<void> markAyahDone(BuildContext context, WidgetRef ref, String verseKey) async {
  final messenger = ScaffoldMessenger.of(context);
  try {
    await ref.read(wirdControllerProvider.notifier).markDone(verseKey);
  } on Object {
    messenger.showSnackBar(const SnackBar(content: Text('Could not save. Try again.')));
  }
}

class _Item extends StatelessWidget {
  const _Item({required this.icon, required this.label, required this.onTap, this.color});

  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final Color? color;

  @override
  Widget build(BuildContext context) => ListTile(
    leading: Icon(icon, color: color ?? context.jariya.soft),
    title: Text(
      label,
      style: TextStyle(
        fontFamily: NoorFonts.inter,
        fontSize: 16,
        color: color ?? context.jariya.ink,
      ),
    ),
    onTap: onTap,
  );
}
