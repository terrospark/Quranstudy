import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';
import 'package:jariya/features/reader/domain/reader_settings.dart';

Future<void> showReaderSettings(BuildContext context) =>
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const FractionallySizedBox(
        heightFactor: 0.8,
        child: ReaderSettingsSheet(),
      ),
    );

class ReaderSettingsSheet extends ConsumerWidget {
  const ReaderSettingsSheet({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(readerSettingsProvider);
    final n = ref.read(readerSettingsProvider.notifier);
    final translations = ref.watch(translationsProvider);
    final reciters = ref.watch(recitersProvider);

    return ListView(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      children: [
        Text('Text size', style: Theme.of(context).textTheme.titleMedium),
        Slider(
          value: s.fontScale,
          min: 0.8,
          max: 2,
          divisions: 12,
          label: '${(s.fontScale * 100).round()}%',
          onChanged: n.setFontScale,
        ),
        SwitchListTile(
          title: const Text('Show translation'),
          value: s.showTranslation,
          onChanged: (v) => n.setShowTranslation(show: v),
        ),
        const Divider(),
        Text('Translation', style: Theme.of(context).textTheme.titleMedium),
        translations.when(
          data: (list) => DropdownButton<int>(
            isExpanded: true,
            value: list.any((t) => t.id == s.translationId)
                ? s.translationId
                : null,
            hint: const Text('Choose a translation'),
            items: [
              for (final t in list)
                DropdownMenuItem(
                  value: t.id,
                  child: Text(
                    '${t.name} (${t.languageName})',
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
            ],
            onChanged: (id) => id == null ? null : n.setTranslation(id),
          ),
          loading: () => const LinearProgressIndicator(),
          error: (_, _) => const Text('Translations could not be loaded'),
        ),
        const SizedBox(height: 16),
        Text('Reciter', style: Theme.of(context).textTheme.titleMedium),
        reciters.when(
          data: (list) => DropdownButton<int>(
            isExpanded: true,
            value: list.any((r) => r.id == s.reciterId) ? s.reciterId : null,
            hint: const Text('Choose a reciter'),
            items: [
              for (final r in list)
                DropdownMenuItem(
                  value: r.id,
                  child: Text(r.label, overflow: TextOverflow.ellipsis),
                ),
            ],
            onChanged: (id) => id == null ? null : n.setReciter(id),
          ),
          loading: () => const LinearProgressIndicator(),
          error: (_, _) => const Text('Reciters could not be loaded'),
        ),
        const SizedBox(height: 24),
      ],
    );
  }
}
