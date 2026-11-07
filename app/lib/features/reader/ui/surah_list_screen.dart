import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/widgets/async_view.dart';
import 'package:jariya/features/account/ui/profile_button.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';

class SurahListScreen extends ConsumerWidget {
  const SurahListScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Read the Quran'),
          actions: const [ProfileButton()],
          bottom: const TabBar(
            tabs: [
              Tab(text: 'Surah'),
              Tab(text: 'Juz'),
            ],
          ),
        ),
        body: const TabBarView(children: [_SurahTab(), _JuzTab()]),
      ),
    );
  }
}

class _SurahTab extends ConsumerWidget {
  const _SurahTab();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return AsyncView(
      value: ref.watch(chaptersProvider),
      onRetry: () => ref.invalidate(chaptersProvider),
      builder: (chapters) => ListView.separated(
        itemCount: chapters.length,
        separatorBuilder: (_, _) => const Divider(height: 1, color: NoorColors.line),
        itemBuilder: (context, i) {
          final c = chapters[i];
          return ListTile(
            leading: _NumberRing('${c.id}'),
            title: Text(
              c.nameSimple,
              style: const TextStyle(
                fontFamily: NoorFonts.sora,
                fontWeight: FontWeight.w600,
                color: NoorColors.white,
              ),
            ),
            subtitle: Text(
              '${c.translatedName} · ${c.versesCount} ayahs',
              style: const TextStyle(fontFamily: NoorFonts.inter, color: NoorColors.grey),
            ),
            trailing: Text(
              c.nameArabic,
              textDirection: TextDirection.rtl,
              style: const TextStyle(
                fontFamily: NoorFonts.kufi,
                fontSize: 20,
                color: NoorColors.white,
              ),
            ),
            onTap: () => context.push('/read/surah/${c.id}'),
          );
        },
      ),
    );
  }
}

class _JuzTab extends ConsumerWidget {
  const _JuzTab();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return AsyncView(
      value: ref.watch(juzsProvider),
      onRetry: () => ref.invalidate(juzsProvider),
      builder: (juzs) => ListView.separated(
        itemCount: juzs.length,
        separatorBuilder: (_, _) => const Divider(height: 1, color: NoorColors.line),
        itemBuilder: (context, i) {
          final j = juzs[i];
          final first = j.verseMapping.entries.isEmpty ? null : j.verseMapping.entries.first;
          final startVerse = first?.value.split('-').first ?? '1';
          return ListTile(
            leading: _NumberRing('${j.number}'),
            title: Text('Juz ${j.number}'),
            subtitle: first == null ? null : Text('Starts at ${first.key}:$startVerse'),
            onTap: first == null
                ? null
                : () => context.push('/read/surah/${first.key}?verse=$startVerse'),
          );
        },
      ),
    );
  }
}

class _NumberRing extends StatelessWidget {
  const _NumberRing(this.label);
  final String label;

  @override
  Widget build(BuildContext context) => Container(
    width: 40,
    height: 40,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      border: Border.all(color: NoorColors.grey),
    ),
    child: Text(
      label,
      style: const TextStyle(fontFamily: NoorFonts.inter, fontSize: 13, color: NoorColors.silver),
    ),
  );
}
