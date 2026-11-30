import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/theme/app_theme.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/reader/domain/display_text.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/reader/domain/reader_settings.dart';
import 'package:jariya/features/reader/ui/ayah_actions_sheet.dart';
import 'package:jariya/features/reader/ui/word_sheet.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';

const _wordMaxWidth = 110.0;
const _wordRadius = 12.0;

/// Follow-along highlight colours: a tinted pill on the current word and a
/// softer band behind the current ayah, in the theme accent so they stay
/// visible in light and dark. The Quran text itself keeps its ink colour.
({Color word, Color band}) verseHighlight(JariyaTheme t) => (
  word: t.accent.withValues(alpha: 0.26),
  band: t.accent.withValues(alpha: 0.09),
);

/// Eastern Arabic-Indic digits for the ayah marker.
String arabicIndic(int n) =>
    '$n'.split('').map((d) => String.fromCharCode(0x0660 + int.parse(d))).join();

/// One ayah in the "ayah focus" layout: word grid, ring, translation.
class VerseTile extends ConsumerWidget {
  const VerseTile({required this.verse, super.key});

  final Verse verse;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final settings = ref.watch(readerSettingsProvider);
    final audio = ref.watch(
      audioControllerProvider.select(
        (s) => (
          s.currentVerseKey == verse.verseKey,
          s.currentVerseKey == verse.verseKey ? s.currentWord : null,
        ),
      ),
    );
    final (playing, playingWord) = audio;
    // The fade is motion, not glass: only reduced motion turns it off.
    final fade = motionOn(context) ? NoorMotion.highlight : Duration.zero;
    final highlight = verseHighlight(context.jariya);
    final fontSize = 27 * settings.fontScale;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12),
      child: Column(
        children: [
          AnimatedContainer(
            // Only the band behind the text fades; the Quran text itself never animates.
            duration: fade,
            curve: Curves.easeOut,
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
            decoration: BoxDecoration(
              color: playing ? highlight.band : Colors.transparent,
              borderRadius: BorderRadius.circular(18),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Directionality(
                  textDirection: TextDirection.rtl,
                  child: Wrap(
                    spacing: 14,
                    runSpacing: 8,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      for (final w in verse.words)
                        if (!w.isAyahEnd)
                          _WordCell(
                            word: w,
                            fontSize: fontSize,
                            fontScale: settings.fontScale,
                            active: w.isWord && w.position == playingWord,
                            fade: fade,
                          ),
                      _AyahMarker(verse: verse, playing: playing, fade: fade),
                    ],
                  ),
                ),
                if (settings.showTranslation)
                  for (final t in verse.translations)
                    Padding(
                      padding: const EdgeInsets.only(top: 12),
                      child: Text.rich(
                        TextSpan(
                          children: [
                            TextSpan(
                              text: translationForDisplay(t.text),
                              style: TextStyle(color: context.jariya.soft),
                            ),
                            TextSpan(
                              text: ' (${verse.verseNumber})',
                              style: TextStyle(color: context.jariya.muted),
                            ),
                          ],
                        ),
                        style: const TextStyle(
                          fontFamily: NoorFonts.inter,
                          fontSize: 14.5,
                          height: 1.5,
                        ),
                      ),
                    ),
              ],
            ),
          ),
          // Flat 1 px divider, outside the playing band.
          SizedBox(
            height: 1,
            width: double.infinity,
            child: ColoredBox(color: context.jariya.glassEdge),
          ),
        ],
      ),
    );
  }
}

/// Ringed circle holding the ayah number; opens the ayah actions sheet.
/// Ayahs in today's daily portion also show a check beside it.
class _AyahMarker extends ConsumerWidget {
  const _AyahMarker({required this.verse, required this.playing, required this.fade});

  final Verse verse;
  final bool playing;
  final Duration fade;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // null = not part of today's portion; otherwise whether it is done.
    final done = ref.watch(
      dailyPortionControllerProvider.select((a) {
        final p = a.value?.portion;
        return p != null && p.contains(verse.verseKey) ? p.isDone(verse.verseKey) : null;
      }),
    );
    final color = playing ? context.jariya.accent : context.jariya.muted;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Semantics(
          button: true,
          label: 'Ayah ${verse.verseNumber}, actions',
          excludeSemantics: true,
          onTap: () => showAyahActions(context, verse),
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () => showAyahActions(context, verse),
            child: SizedBox(
              width: 44,
              height: 44,
              child: Center(
                child: AnimatedContainer(
                  duration: fade,
                  width: 30,
                  height: 30,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    border: Border.all(color: color),
                  ),
                  child: Text(
                    arabicIndic(verse.verseNumber),
                    textDirection: TextDirection.rtl,
                    style: TextStyle(fontFamily: NoorFonts.kufi, fontSize: 12, color: color),
                  ),
                ),
              ),
            ),
          ),
        ),
        if (done != null)
          IconButton(
            tooltip: done ? 'Done' : 'Mark ayah done',
            constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
            iconSize: 20,
            color: done ? context.jariya.accent : context.jariya.muted,
            disabledColor: context.jariya.accent,
            icon: Icon(done ? Icons.check_circle : Icons.check_circle_outline),
            onPressed: done ? null : () => markAyahDone(context, ref, verse.verseKey),
          ),
      ],
    );
  }
}

/// One word: Arabic over its meaning, tappable for the word sheet.
class _WordCell extends StatelessWidget {
  const _WordCell({
    required this.word,
    required this.fontSize,
    required this.fontScale,
    required this.active,
    required this.fade,
  });

  final Word word;
  final double fontSize;
  final double fontScale;
  final bool active;
  final Duration fade;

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
          color: context.jariya.ink,
        ),
      ),
    );
    final meaning = Text(
      word.translation.text,
      textAlign: TextAlign.center,
      textDirection: TextDirection.ltr,
      style: TextStyle(
        fontFamily: NoorFonts.inter,
        fontSize: 12.5,
        color: active ? context.jariya.ink : context.jariya.muted,
      ),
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
      borderRadius: BorderRadius.circular(_wordRadius),
      onTap: () => showWordSheet(context, word),
      child: Semantics(
        button: true,
        label: '${word.transliteration.text}: ${word.translation.text}',
        child: AnimatedContainer(
          key: Key('word-${word.location}'),
          duration: fade,
          decoration: BoxDecoration(
            color: active ? verseHighlight(context.jariya).word : Colors.transparent,
            borderRadius: BorderRadius.circular(_wordRadius),
          ),
          child: cell,
        ),
      ),
    );
  }
}
