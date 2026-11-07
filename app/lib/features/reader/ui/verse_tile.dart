import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/theme/app_theme.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/hifz/domain/hifz_models.dart';
import 'package:jariya/features/hifz/domain/hifz_state.dart';
import 'package:jariya/features/reader/domain/display_text.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/reader/domain/reader_settings.dart';
import 'package:jariya/features/reader/ui/word_sheet.dart';

/// One ayah: tappable Arabic words (right-to-left), translation and actions.
class VerseTile extends ConsumerWidget {
  const VerseTile({required this.verse, this.trailingActions = const [], super.key});

  final Verse verse;

  /// Extra actions (e.g. memorization status) supplied by other features.
  final List<Widget> trailingActions;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final settings = ref.watch(readerSettingsProvider);
    final playingKey = ref.watch(audioControllerProvider.select((s) => s.currentVerseKey));
    final theme = Theme.of(context);
    final highlighted = playingKey == verse.verseKey;
    final fontSize = 28 * settings.fontScale;

    return Container(
      color: highlighted ? theme.colorScheme.primaryContainer.withValues(alpha: 0.35) : null,
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Chip(label: Text(verse.verseKey), visualDensity: VisualDensity.compact),
              const Spacer(),
              ...trailingActions,
              if (ref.watch(activeLearnerProvider) != null) _HifzStatusButton(verse: verse),
              IconButton(
                tooltip: 'Play from this ayah',
                icon: const Icon(Icons.play_arrow),
                onPressed: () => ref
                    .read(audioControllerProvider.notifier)
                    .playChapter(verse.chapter, fromVerseKey: verse.verseKey),
              ),
              IconButton(
                tooltip: 'Repeat this ayah',
                icon: const Icon(Icons.repeat_one),
                onPressed: () => ref
                    .read(audioControllerProvider.notifier)
                    .playChapter(
                      verse.chapter,
                      fromVerseKey: verse.verseKey,
                      toVerseKey: verse.verseKey,
                      repeatEach: 0,
                    ),
              ),
            ],
          ),
          Directionality(
            textDirection: TextDirection.rtl,
            child: Wrap(
              spacing: 6,
              runSpacing: 4,
              children: [for (final w in verse.words) _WordButton(word: w, fontSize: fontSize)],
            ),
          ),
          if (settings.showTranslation)
            for (final t in verse.translations)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(translationForDisplay(t.text), style: theme.textTheme.bodyLarge),
              ),
        ],
      ),
    );
  }
}

class _WordButton extends StatelessWidget {
  const _WordButton({required this.word, required this.fontSize});

  final Word word;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    final text = Text(
      word.textUthmani,
      textDirection: TextDirection.rtl,
      style: TextStyle(fontFamily: quranFontFamily, fontSize: fontSize, height: 1.9),
    );
    if (!word.isWord) return text;
    return InkWell(
      borderRadius: BorderRadius.circular(6),
      onTap: () => showWordSheet(context, word),
      child: Semantics(
        button: true,
        label: '${word.transliteration.text}: ${word.translation.text}',
        child: text,
      ),
    );
  }
}

/// Shows and cycles this ayah's memorization status (new → learning → memorized).
class _HifzStatusButton extends ConsumerWidget {
  const _HifzStatusButton({required this.verse});
  final Verse verse;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final progress = ref.watch(chapterHifzProvider(verse.chapter)).value;
    final status = progress?[verse.verseKey]?.status ?? AyahStatus.newAyah;
    final icon = switch (status) {
      AyahStatus.newAyah => Icons.bookmark_border,
      AyahStatus.learning => Icons.bookmark_added_outlined,
      AyahStatus.memorized => Icons.bookmark_added,
    };
    return IconButton(
      tooltip: 'Memorization: ${status.label} (tap to change)',
      icon: Icon(icon),
      onPressed: () =>
          ref.read(chapterHifzProvider(verse.chapter).notifier).setStatus([verse], status.next),
    );
  }
}
