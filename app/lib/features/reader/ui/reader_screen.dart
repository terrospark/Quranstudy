import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/widgets/async_view.dart';
import 'package:jariya/core/widgets/quran_text.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/audio/ui/audio_options_sheet.dart';
import 'package:jariya/features/hifz/domain/hifz_models.dart';
import 'package:jariya/features/hifz/domain/hifz_state.dart';
import 'package:jariya/features/lessons/data/lesson_repository.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/reader/domain/reader_settings.dart';
import 'package:jariya/features/reader/ui/mushaf_view.dart';
import 'package:jariya/features/reader/ui/reader_settings_sheet.dart';
import 'package:jariya/features/reader/ui/verse_tile.dart';
import 'package:scrollable_positioned_list/scrollable_positioned_list.dart';

/// Bismillah as a display heading before surahs (not part of the ayah text).
const _bismillah = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';

/// The Noor reader: top bar, ayah-focus list (or Mushaf pages) and a floating pill bar.
class ReaderScreen extends ConsumerStatefulWidget {
  const ReaderScreen({required this.chapterId, this.initialVerse, super.key});

  final int chapterId;
  final int? initialVerse;

  @override
  ConsumerState<ReaderScreen> createState() => _ReaderScreenState();
}

class _ReaderScreenState extends ConsumerState<ReaderScreen> {
  final _positions = ItemPositionsListener.create();

  @override
  Widget build(BuildContext context) {
    final chapterId = widget.chapterId;
    final mode = ref.watch(readerSettingsProvider.select((s) => s.mode));
    final chapter = ref.watch(chapterProvider(chapterId));

    ref.listen(audioControllerProvider.select((s) => s.status), (_, status) {
      if (status != AudioStatus.error) return;
      final msg = ref.read(audioControllerProvider).errorMessage;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(msg ?? 'Audio could not be played')));
    });

    return Scaffold(
      backgroundColor: NoorColors.charcoal,
      body: SafeArea(
        child: Stack(
          children: [
            Column(
              children: [
                _TopBar(chapterId: chapterId, chapter: chapter.value, mode: mode),
                Expanded(
                  child: mode == ReaderMode.verse
                      ? _VerseList(
                          chapterId: chapterId,
                          initialVerse: widget.initialVerse,
                          positions: _positions,
                        )
                      : AsyncView<Chapter>(
                          value: chapter,
                          builder: (c) => MushafView(initialPage: c.firstPage),
                        ),
                ),
              ],
            ),
            Positioned(
              left: 0,
              right: 0,
              bottom: 16,
              child: Center(
                child: _ReaderPillBar(chapterId: chapterId, mode: mode, positions: _positions),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _TopBar extends ConsumerWidget {
  const _TopBar({required this.chapterId, required this.chapter, required this.mode});

  final int chapterId;
  final Chapter? chapter;
  final ReaderMode mode;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final stars = ref.watch(lessonProgressProvider).value?.totalStars ?? 0;
    final audioActive = ref.watch(audioControllerProvider.select((s) => s.plan != null));
    final modeNotifier = ref.read(readerSettingsProvider.notifier);
    final inVerse = mode == ReaderMode.verse;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 4, 0),
      child: Row(
        children: [
          NoorChip(icon: Icons.star_rounded, label: '$stars'),
          Expanded(
            child: Semantics(
              header: true,
              label: chapter?.nameSimple ?? 'Surah $chapterId',
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 8),
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    chapter?.nameArabic ?? '',
                    textDirection: TextDirection.rtl,
                    style: const TextStyle(
                      fontFamily: NoorFonts.kufi,
                      fontWeight: FontWeight.w600,
                      fontSize: 22,
                      color: NoorColors.white,
                    ),
                  ),
                ),
              ),
            ),
          ),
          if (audioActive)
            IconButton(
              tooltip: 'Audio options',
              color: NoorColors.silver,
              icon: const Icon(Icons.tune),
              onPressed: () => showAudioOptions(context),
            ),
          IconButton(
            tooltip: inVerse ? 'Mushaf page' : 'Verse by verse',
            color: NoorColors.silver,
            icon: Icon(inVerse ? Icons.auto_stories_outlined : Icons.view_agenda_outlined),
            onPressed: () => modeNotifier.setMode(inVerse ? ReaderMode.mushaf : ReaderMode.verse),
          ),
          IconButton(
            tooltip: 'Close',
            color: NoorColors.silver,
            icon: const Icon(Icons.close),
            onPressed: () =>
                Navigator.of(context).canPop() ? Navigator.of(context).pop() : context.go('/read'),
          ),
        ],
      ),
    );
  }
}

class _ReaderPillBar extends ConsumerWidget {
  const _ReaderPillBar({required this.chapterId, required this.mode, required this.positions});

  final int chapterId;
  final ReaderMode mode;
  final ItemPositionsListener positions;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final audio = ref.watch(audioControllerProvider);
    final ctrl = ref.read(audioControllerProvider.notifier);
    final playing = audio.status == AudioStatus.playing;
    final loading = audio.status == AudioStatus.loading;
    final inVerse = mode == ReaderMode.verse;
    final learner = ref.watch(activeLearnerProvider);
    final verses = ref.watch(chapterVersesProvider(chapterId)).value;
    final bismillah = ref.watch(chapterProvider(chapterId)).value?.bismillahPre ?? false;
    final hifz = ref.watch(chapterHifzProvider(chapterId)).value;

    return ValueListenableBuilder<Iterable<ItemPosition>>(
      valueListenable: positions.itemPositions,
      builder: (context, visible, _) {
        final verse = learner == null
            ? null
            : _focusVerse(verses, bismillah, audio.currentVerseKey, visible);
        final status = verse == null
            ? AyahStatus.newAyah
            : hifz?[verse.verseKey]?.status ?? AyahStatus.newAyah;
        return PillBar(
          items: [
            PillBarItem(
              icon: inVerse ? Icons.menu_book_outlined : Icons.format_list_numbered,
              tooltip: inVerse ? 'Mushaf view' : 'Verse view',
              onTap: () => ref
                  .read(readerSettingsProvider.notifier)
                  .setMode(inVerse ? ReaderMode.mushaf : ReaderMode.verse),
            ),
            PillBarItem(
              icon: playing ? Icons.pause : Icons.play_arrow,
              tooltip: loading
                  ? 'Loading'
                  : playing
                  ? 'Pause'
                  : 'Play',
              raised: true,
              onTap: loading
                  ? null
                  : () => playing
                        ? ctrl.pause()
                        : audio.plan == null
                        ? ctrl.playChapter(chapterId)
                        : ctrl.resume(),
              onLongPress: () => showAudioOptions(context),
            ),
            // Mushaf mode has no visible-ayah focus, so the item would act on an unseen ayah.
            if (learner != null && inVerse)
              PillBarItem(
                icon: switch (status) {
                  AyahStatus.newAyah => Icons.bookmark_border,
                  AyahStatus.learning => Icons.bookmark_added_outlined,
                  AyahStatus.memorized => Icons.bookmark_added,
                },
                tooltip: 'Memorization: ${status.label} (tap to change)',
                onTap: verse == null
                    ? null
                    : () => ref.read(chapterHifzProvider(chapterId).notifier).setStatus([
                        verse,
                      ], status.next),
              ),
            PillBarItem(
              icon: Icons.text_fields,
              tooltip: 'Reading settings',
              onTap: () => showReaderSettings(context),
            ),
          ],
        );
      },
    );
  }

  /// The playing ayah, else the first ayah on screen.
  Verse? _focusVerse(
    List<Verse>? verses,
    bool bismillah,
    String? playingKey,
    Iterable<ItemPosition> visible,
  ) {
    if (verses == null || verses.isEmpty) return null;
    if (playingKey != null) {
      for (final v in verses) {
        if (v.verseKey == playingKey) return v;
      }
    }
    final offset = bismillah ? 1 : 0;
    var first = visible.isEmpty ? 0 : visible.map((p) => p.index).reduce((a, b) => a < b ? a : b);
    first = (first - offset).clamp(0, verses.length - 1);
    return verses[first];
  }
}

class _VerseList extends ConsumerWidget {
  const _VerseList({required this.chapterId, required this.positions, this.initialVerse});
  final int chapterId;
  final int? initialVerse;
  final ItemPositionsListener positions;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final chapter = ref.watch(chapterProvider(chapterId)).value;
    return AsyncView<List<Verse>>(
      value: ref.watch(chapterVersesProvider(chapterId)),
      onRetry: () => ref.invalidate(chapterVersesProvider(chapterId)),
      builder: (verses) {
        final showBismillah = chapter?.bismillahPre ?? false;
        final offset = showBismillah ? 1 : 0;
        final initialIndex = initialVerse == null
            ? 0
            : (verses.indexWhere((v) => v.verseNumber == initialVerse) + offset).clamp(
                0,
                verses.length,
              );
        return ScrollablePositionedList.separated(
          initialScrollIndex: initialIndex,
          itemPositionsListener: positions,
          padding: const EdgeInsets.only(bottom: 120),
          itemCount: verses.length + offset,
          separatorBuilder: (_, _) => const SizedBox(height: 4),
          itemBuilder: (_, i) {
            if (showBismillah && i == 0) {
              return const Padding(
                padding: EdgeInsets.all(16),
                child: QuranText(_bismillah, textAlign: TextAlign.center),
              );
            }
            return VerseTile(verse: verses[i - offset]);
          },
        );
      },
    );
  }
}
