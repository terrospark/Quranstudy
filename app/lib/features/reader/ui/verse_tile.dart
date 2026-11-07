import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/theme/app_theme.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/hifz/domain/hifz_models.dart';
import 'package:jariya/features/hifz/domain/hifz_state.dart';
import 'package:jariya/features/reader/domain/display_text.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/reader/domain/reader_settings.dart';
import 'package:jariya/features/reader/ui/word_sheet.dart';
import 'package:jariya/features/wird/domain/wird_controller.dart';

const _wordMaxWidth = 110.0;

/// Eastern Arabic-Indic digits for the ayah marker.
String arabicIndic(int n) =>
    '$n'.split('').map((d) => String.fromCharCode(0x0660 + int.parse(d))).join();

/// One ayah in the "ayah focus" layout: word grid, marker, translation, actions.
class VerseTile extends ConsumerWidget {
  const VerseTile({required this.verse, this.trailingActions = const [], super.key});

  final Verse verse;

  /// Extra actions (e.g. memorization status) supplied by other features.
  final List<Widget> trailingActions;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final settings = ref.watch(readerSettingsProvider);
    final highlighted = ref.watch(
      audioControllerProvider.select((s) => s.currentVerseKey == verse.verseKey),
    );
    final fontSize = 28 * settings.fontScale;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      child: AnimatedContainer(
        // Only the band behind the text fades; the Quran text itself never animates.
        duration: NoorMotion.highlight,
        curve: Curves.easeOut,
        padding: const EdgeInsets.fromLTRB(12, 12, 12, 4),
        decoration: BoxDecoration(
          color: highlighted ? NoorColors.sky.withValues(alpha: 0.12) : const Color(0x00000000),
          borderRadius: BorderRadius.circular(NoorRadii.r20),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Directionality(
              textDirection: TextDirection.rtl,
              child: Wrap(
                spacing: 12,
                runSpacing: 8,
                children: [
                  for (final w in verse.words)
                    if (!w.isAyahEnd)
                      _WordCell(word: w, fontSize: fontSize, fontScale: settings.fontScale),
                  _AyahMarker(number: verse.verseNumber),
                ],
              ),
            ),
            if (settings.showTranslation)
              for (final t in verse.translations)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(
                    translationForDisplay(t.text),
                    style: const TextStyle(
                      fontFamily: NoorFonts.inter,
                      fontSize: 15,
                      height: 1.5,
                      color: NoorColors.silver,
                    ),
                  ),
                ),
            _Actions(verse: verse, trailingActions: trailingActions),
          ],
        ),
      ),
    );
  }
}

class _Actions extends ConsumerWidget {
  const _Actions({required this.verse, required this.trailingActions});

  final Verse verse;
  final List<Widget> trailingActions;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // null = not part of today's portion; otherwise whether it is done.
    final done = ref.watch(
      wirdControllerProvider.select((a) {
        final p = a.value?.portion;
        return p != null && p.contains(verse.verseKey) ? p.isDone(verse.verseKey) : null;
      }),
    );
    return Wrap(
      crossAxisAlignment: WrapCrossAlignment.center,
      alignment: WrapAlignment.end,
      children: [
        Text(
          verse.verseKey,
          style: const TextStyle(fontFamily: NoorFonts.inter, fontSize: 12, color: NoorColors.grey),
        ),
        const SizedBox(width: 8),
        ...trailingActions,
        if (ref.watch(activeLearnerProvider) != null) _HifzStatusButton(verse: verse),
        IconButton(
          tooltip: 'Play from this ayah',
          color: NoorColors.silver,
          icon: const Icon(Icons.play_arrow),
          onPressed: () => ref
              .read(audioControllerProvider.notifier)
              .playChapter(verse.chapter, fromVerseKey: verse.verseKey),
        ),
        IconButton(
          tooltip: 'Repeat this ayah',
          color: NoorColors.silver,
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
        if (done != null)
          IconButton(
            tooltip: done ? 'Done' : 'Mark ayah done',
            color: done ? NoorColors.sky : NoorColors.silver,
            disabledColor: NoorColors.sky,
            icon: Icon(done ? Icons.check_circle : Icons.check_circle_outline),
            onPressed: done ? null : () => _markDone(context, ref),
          ),
      ],
    );
  }

  Future<void> _markDone(BuildContext context, WidgetRef ref) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(wirdControllerProvider.notifier).markDone(verse.verseKey);
    } on Object {
      messenger.showSnackBar(const SnackBar(content: Text('Could not save. Try again.')));
    }
  }
}

/// Ringed circle holding the ayah number in Arabic-Indic digits.
class _AyahMarker extends StatelessWidget {
  const _AyahMarker({required this.number});
  final int number;

  @override
  Widget build(BuildContext context) => Container(
    width: 36,
    height: 36,
    margin: const EdgeInsets.only(top: 8),
    alignment: Alignment.center,
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      border: Border.all(color: NoorColors.grey),
    ),
    child: Text(
      arabicIndic(number),
      textDirection: TextDirection.rtl,
      style: const TextStyle(fontFamily: NoorFonts.kufi, fontSize: 13, color: NoorColors.silver),
    ),
  );
}

/// One word: Arabic over its meaning, tappable for the word sheet.
class _WordCell extends StatelessWidget {
  const _WordCell({required this.word, required this.fontSize, required this.fontScale});

  final Word word;
  final double fontSize;
  final double fontScale;

  @override
  Widget build(BuildContext context) {
    final arabic = FittedBox(
      fit: BoxFit.scaleDown,
      child: Text(
        word.textUthmani,
        textDirection: TextDirection.rtl,
        locale: const Locale('ar'),
        style: TextStyle(
          fontFamily: quranFontFamily,
          fontSize: fontSize,
          height: 2.1,
          color: NoorColors.white,
        ),
      ),
    );
    final meaning = Text(
      word.translation.text,
      textAlign: TextAlign.center,
      textDirection: TextDirection.ltr,
      style: const TextStyle(fontFamily: NoorFonts.inter, fontSize: 12, color: NoorColors.grey),
    );
    // The cap follows the text size; a single word only shrinks when it alone
    // is wider than the line.
    final cell = LayoutBuilder(
      builder: (context, box) => ConstrainedBox(
        constraints: BoxConstraints(
          minWidth: 44,
          minHeight: 44,
          maxWidth: (_wordMaxWidth * fontScale).clamp(44, box.maxWidth),
        ),
        child: Column(mainAxisSize: MainAxisSize.min, children: [arabic, if (word.isWord) meaning]),
      ),
    );
    if (!word.isWord) return cell;
    return InkWell(
      borderRadius: BorderRadius.circular(NoorRadii.r14),
      onTap: () => showWordSheet(context, word),
      child: Semantics(
        button: true,
        label: '${word.transliteration.text}: ${word.translation.text}',
        child: cell,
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
      color: NoorColors.silver,
      icon: Icon(icon),
      onPressed: () =>
          ref.read(chapterHifzProvider(verse.chapter).notifier).setStatus([verse], status.next),
    );
  }
}
