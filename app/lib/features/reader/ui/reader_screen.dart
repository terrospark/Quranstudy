import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/widgets/async_view.dart';
import 'package:jariya/core/widgets/quran_text.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/audio/ui/audio_bar.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/reader/domain/reader_settings.dart';
import 'package:jariya/features/reader/ui/mushaf_view.dart';
import 'package:jariya/features/reader/ui/reader_settings_sheet.dart';
import 'package:jariya/features/reader/ui/verse_tile.dart';
import 'package:scrollable_positioned_list/scrollable_positioned_list.dart';

/// Bismillah as a display heading before surahs (not part of the ayah text).
const _bismillah = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';

class ReaderScreen extends ConsumerWidget {
  const ReaderScreen({required this.chapterId, this.initialVerse, super.key});

  final int chapterId;
  final int? initialVerse;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final chapter = ref.watch(chapterProvider(chapterId));
    final mode = ref.watch(readerSettingsProvider.select((s) => s.mode));
    final title =
        chapter.whenOrNull(data: (c) => '${c.id}. ${c.nameSimple}') ??
        'Surah $chapterId';

    return Scaffold(
      appBar: AppBar(
        title: Text(title),
        actions: [
          SegmentedButton<ReaderMode>(
            showSelectedIcon: false,
            segments: const [
              ButtonSegment(
                value: ReaderMode.verse,
                icon: Icon(Icons.view_agenda_outlined),
                tooltip: 'Verse by verse',
              ),
              ButtonSegment(
                value: ReaderMode.mushaf,
                icon: Icon(Icons.auto_stories_outlined),
                tooltip: 'Mushaf page',
              ),
            ],
            selected: {mode},
            onSelectionChanged: (s) =>
                ref.read(readerSettingsProvider.notifier).setMode(s.first),
          ),
          IconButton(
            tooltip: 'Reading settings',
            icon: const Icon(Icons.tune),
            onPressed: () => showReaderSettings(context),
          ),
        ],
      ),
      body: mode == ReaderMode.verse
          ? _VerseList(chapterId: chapterId, initialVerse: initialVerse)
          : AsyncView<Chapter>(
              value: chapter,
              builder: (c) => MushafView(initialPage: c.firstPage),
            ),
      bottomNavigationBar: const AudioBar(),
      floatingActionButton: _PlaySurahButton(chapterId: chapterId),
    );
  }
}

class _PlaySurahButton extends ConsumerWidget {
  const _PlaySurahButton({required this.chapterId});
  final int chapterId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final active = ref.watch(
      audioControllerProvider.select((s) => s.plan != null),
    );
    if (active) return const SizedBox.shrink();
    return FloatingActionButton.extended(
      icon: const Icon(Icons.headphones),
      label: const Text('Listen'),
      onPressed: () =>
          ref.read(audioControllerProvider.notifier).playChapter(chapterId),
    );
  }
}

class _VerseList extends ConsumerWidget {
  const _VerseList({required this.chapterId, this.initialVerse});
  final int chapterId;
  final int? initialVerse;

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
            : (verses.indexWhere((v) => v.verseNumber == initialVerse) + offset)
                  .clamp(0, verses.length);
        return ScrollablePositionedList.separated(
          initialScrollIndex: initialIndex,
          padding: const EdgeInsets.only(bottom: 96),
          itemCount: verses.length + offset,
          separatorBuilder: (_, _) => const Divider(height: 1),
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
