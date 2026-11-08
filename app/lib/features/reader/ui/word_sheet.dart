import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/theme/app_theme.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/reader/domain/models.dart';

Future<void> showWordSheet(BuildContext context, Word word) => showModalBottomSheet<void>(
  useRootNavigator: true,
  context: context,
  showDragHandle: true,
  isScrollControlled: true,
  backgroundColor: context.jariya.surface,
  builder: (_) => WordSheet(word: word),
);

/// Word-by-word study: meaning, transliteration and pronunciation of one word.
class WordSheet extends ConsumerWidget {
  const WordSheet({required this.word, super.key});

  final Word word;

  /// "1:2:3" -> ("1:2", position 3); falls back to the word's own position.
  (String, int) get _where {
    final parts = word.location.split(':');
    if (parts.length == 3) return ('${parts[0]}:${parts[1]}', int.tryParse(parts[2]) ?? 0);
    return (word.location, word.position);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (verseKey, position) = _where;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SectionLabel('Word $position · Ayah $verseKey'),
            const SizedBox(height: 12),
            Text(
              word.translation.text,
              style: TextStyle(
                fontFamily: NoorFonts.sora,
                fontWeight: FontWeight.w600,
                fontSize: 24,
                color: context.jariya.ink,
              ),
            ),
            if (word.transliteration.text.isNotEmpty) ...[
              const SizedBox(height: 4),
              Text(
                word.transliteration.text,
                style: TextStyle(
                  fontFamily: NoorFonts.inter,
                  fontStyle: FontStyle.italic,
                  fontSize: 16,
                  color: context.jariya.muted,
                ),
              ),
            ],
            const SizedBox(height: 16),
            Align(
              child: Directionality(
                textDirection: TextDirection.rtl,
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    word.textUthmani,
                    locale: const Locale('ar'),
                    style: TextStyle(
                      fontFamily: quranFontFamily,
                      fontSize: 48,
                      height: 2.1,
                      color: context.jariya.ink,
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 16),
            if (word.audioUrl != null)
              NoorButton(
                label: 'Hear it',
                kind: NoorButtonKind.secondary,
                icon: Icons.volume_up,
                onPressed: () => ref.read(wordAudioProvider)(word.audioUrl!),
              ),
            const SizedBox(height: 16),
            Text(
              'Word data from Quran Foundation',
              style: TextStyle(
                fontFamily: NoorFonts.inter,
                fontSize: 12,
                color: context.jariya.muted,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
