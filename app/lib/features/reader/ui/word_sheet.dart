import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/widgets/quran_text.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/reader/domain/models.dart';

Future<void> showWordSheet(BuildContext context, Word word) =>
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (_) => WordSheet(word: word),
    );

/// Word-by-word study: meaning, transliteration and pronunciation of one word.
class WordSheet extends ConsumerWidget {
  const WordSheet({required this.word, super.key});

  final Word word;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            QuranText(
              word.textUthmani,
              fontSize: 44,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 8),
            if (word.transliteration.text.isNotEmpty)
              Text(
                word.transliteration.text,
                style: theme.textTheme.titleMedium?.copyWith(
                  fontStyle: FontStyle.italic,
                ),
              ),
            const SizedBox(height: 4),
            Text(word.translation.text, style: theme.textTheme.titleLarge),
            const SizedBox(height: 4),
            Text('Word ${word.location}', style: theme.textTheme.bodySmall),
            const SizedBox(height: 16),
            if (word.audioUrl != null)
              FilledButton.icon(
                icon: const Icon(Icons.volume_up),
                label: const Text('Listen'),
                onPressed: () => ref.read(wordAudioProvider)(word.audioUrl!),
              ),
          ],
        ),
      ),
    );
  }
}
