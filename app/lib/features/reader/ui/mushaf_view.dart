import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/theme/app_theme.dart';
import 'package:jariya/core/widgets/async_view.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/reader/domain/mushaf_layout.dart';
import 'package:jariya/features/reader/domain/reader_settings.dart';
import 'package:jariya/features/reader/ui/word_sheet.dart';

const mushafPageCount = 604;

/// Madani Mushaf page view (604 pages), swiped right-to-left like a printed Mushaf.
class MushafView extends StatefulWidget {
  const MushafView({required this.initialPage, this.onPageChanged, super.key});

  final int initialPage;
  final ValueChanged<int>? onPageChanged;

  @override
  State<MushafView> createState() => _MushafViewState();
}

class _MushafViewState extends State<MushafView> {
  late final _controller = PageController(
    initialPage: widget.initialPage.clamp(1, mushafPageCount) - 1,
  );

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: PageView.builder(
        controller: _controller,
        itemCount: mushafPageCount,
        onPageChanged: (i) => widget.onPageChanged?.call(i + 1),
        itemBuilder: (_, i) => MushafPage(page: i + 1),
      ),
    );
  }
}

class MushafPage extends ConsumerWidget {
  const MushafPage({required this.page, super.key});

  final int page;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final scale = ref.watch(readerSettingsProvider.select((s) => s.fontScale));
    return AsyncView<List<Verse>>(
      value: ref.watch(mushafPageProvider(page)),
      onRetry: () => ref.invalidate(mushafPageProvider(page)),
      builder: (verses) {
        final lines = mushafLines(verses);
        return SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 16),
          child: Column(
            children: [
              for (final line in lines)
                _MushafLine(words: line, fontSize: 22 * scale),
              const SizedBox(height: 12),
              Text('$page', style: Theme.of(context).textTheme.labelLarge),
            ],
          ),
        );
      },
    );
  }
}

class _MushafLine extends StatelessWidget {
  const _MushafLine({required this.words, required this.fontSize});

  final List<Word> words;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: Row(
          textDirection: TextDirection.rtl,
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final w in words)
              GestureDetector(
                onTap: w.isWord ? () => showWordSheet(context, w) : null,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 3),
                  child: Text(
                    w.textUthmani,
                    textDirection: TextDirection.rtl,
                    style: TextStyle(
                      fontFamily: quranFontFamily,
                      fontSize: fontSize,
                      height: 2,
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
