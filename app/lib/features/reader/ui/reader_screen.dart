import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/effects.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/theme/app_theme.dart';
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
      backgroundColor: context.jariya.bg,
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
    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: context.jariya.glassEdge)),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 12, 8),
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
                      chapter == null ? '' : 'سُورَةُ ${chapter!.nameArabic}',
                      textDirection: TextDirection.rtl,
                      style: TextStyle(
                        fontFamily: quranFontFamily,
                        fontSize: 24,
                        color: context.jariya.ink,
                      ),
                    ),
                  ),
                ),
              ),
            ),
            if (audioActive)
              IconButton(
                tooltip: 'Audio options',
                color: context.jariya.soft,
                icon: const Icon(Icons.tune),
                onPressed: () => showAudioOptions(context),
              ),
            _CircleButton(
              tooltip: inVerse ? 'Mushaf page' : 'Verse by verse',
              icon: inVerse ? Icons.auto_stories_outlined : Icons.view_agenda_outlined,
              onTap: () => modeNotifier.setMode(inVerse ? ReaderMode.mushaf : ReaderMode.verse),
            ),
            const SizedBox(width: 8),
            _CircleButton(
              tooltip: 'Close',
              icon: Icons.close,
              onTap: () => Navigator.of(context).canPop()
                  ? Navigator.of(context).pop()
                  : context.go('/read'),
            ),
          ],
        ),
      ),
    );
  }
}

/// 40 px outlined circle icon button used in the reader header, with a 44 px hit area.
class _CircleButton extends StatelessWidget {
  const _CircleButton({required this.tooltip, required this.icon, required this.onTap});

  final String tooltip;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Tooltip(
    message: tooltip,
    child: InkResponse(
      onTap: onTap,
      radius: 22,
      child: SizedBox(
        width: 44,
        height: 44,
        child: Center(
          child: DecoratedBox(
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              border: Border.all(color: context.jariya.glassEdge),
            ),
            child: SizedBox(
              width: 40,
              height: 40,
              child: Icon(icon, size: 20, color: context.jariya.soft),
            ),
          ),
        ),
      ),
    ),
  );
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
              glow: effectsOn(context, ref),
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

class _VerseList extends ConsumerStatefulWidget {
  const _VerseList({required this.chapterId, required this.positions, this.initialVerse});
  final int chapterId;
  final int? initialVerse;
  final ItemPositionsListener positions;

  @override
  ConsumerState<_VerseList> createState() => _VerseListState();
}

class _VerseListState extends ConsumerState<_VerseList> {
  static const _followPause = Duration(seconds: 4);
  static const _pillClearance = 88.0;

  final _scroll = ItemScrollController();
  // A timer rather than timestamps, so fake time drives it in tests.
  Timer? _pauseFollow;

  @override
  void dispose() {
    _pauseFollow?.cancel();
    super.dispose();
  }

  void _follow(String? key) {
    if (key == null || !_scroll.isAttached) return;
    if (_pauseFollow?.isActive ?? false) return;
    final verses = ref.read(chapterVersesProvider(widget.chapterId)).value;
    if (verses == null) return;
    final i = verses.indexWhere((v) => v.verseKey == key);
    if (i < 0) return;
    final offset = (ref.read(chapterProvider(widget.chapterId)).value?.bismillahPre ?? false)
        ? 1
        : 0;
    unawaited(
      _scroll.scrollTo(
        index: i + offset,
        alignment: 0.1,
        duration: const Duration(milliseconds: 400),
        curve: Curves.easeInOut,
      ),
    );
  }

  /// Keeps the recited word on screen in long ayahs, unless the user scrolled lately.
  void _followWord(String? verseKey, int? word) {
    if (verseKey == null || word == null) return;
    if (_pauseFollow?.isActive ?? false) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || (_pauseFollow?.isActive ?? false)) return;
      final target = _findWord(context as Element, Key('word-$verseKey:$word'));
      final box = target?.renderObject;
      final list = context.findRenderObject();
      if (target == null || box is! RenderBox || !box.attached) return;
      if (list is! RenderBox || !list.attached) return;
      final top = box.localToGlobal(Offset.zero).dy;
      final listTop = list.localToGlobal(Offset.zero).dy;
      // The bottom margin keeps the word clear of the floating pill bar.
      if (top >= listTop && top + box.size.height <= listTop + list.size.height - _pillClearance) {
        return;
      }
      Scrollable.ensureVisible(
        target,
        alignment: 0.2,
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeInOut,
      );
    });
  }

  Element? _findWord(Element root, Key key) {
    Element? found;
    void visit(Element e) {
      if (found != null) return;
      if (e.widget.key == key) {
        found = e;
        return;
      }
      e.visitChildren(visit);
    }

    root.visitChildren(visit);
    return found;
  }

  @override
  Widget build(BuildContext context) {
    ref
      ..listen(audioControllerProvider.select((s) => s.currentVerseKey), (_, key) => _follow(key))
      ..listen(
        audioControllerProvider.select((s) => (s.currentVerseKey, s.currentWord)),
        (_, w) => _followWord(w.$1, w.$2),
      );
    final chapter = ref.watch(chapterProvider(widget.chapterId)).value;
    return AsyncView<List<Verse>>(
      value: ref.watch(chapterVersesProvider(widget.chapterId)),
      onRetry: () => ref.invalidate(chapterVersesProvider(widget.chapterId)),
      builder: (verses) {
        final showBismillah = chapter?.bismillahPre ?? false;
        final offset = showBismillah ? 1 : 0;
        final initialIndex = widget.initialVerse == null
            ? 0
            : (verses.indexWhere((v) => v.verseNumber == widget.initialVerse) + offset).clamp(
                0,
                verses.length,
              );
        return NotificationListener<UserScrollNotification>(
          onNotification: (_) {
            _pauseFollow?.cancel();
            _pauseFollow = Timer(_followPause, () {});
            return false;
          },
          child: ScrollablePositionedList.separated(
            itemScrollController: _scroll,
            initialScrollIndex: initialIndex,
            itemPositionsListener: widget.positions,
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
          ),
        );
      },
    );
  }
}
