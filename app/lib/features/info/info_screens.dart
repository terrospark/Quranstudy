import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/shimmer.dart';
import 'package:jariya/core/jariya/theme_settings.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/features/account/data/account_repository.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_models.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/info/simple_markdown.dart';
import 'package:jariya/features/onboarding/domain/onboarding.dart';
import 'package:jariya/features/reader/ui/reader_settings_sheet.dart';
import 'package:url_launcher/url_launcher.dart';

/// Opens links in the external browser (never inside the app).
final linkOpenerProvider = Provider<Future<bool> Function(Uri)>(
  (_) =>
      (uri) => launchUrl(uri, mode: LaunchMode.externalApplication),
);

class SupportScreen extends ConsumerWidget {
  const SupportScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = Theme.of(context).textTheme;
    final website = ref.watch(appConfigProvider).foundationWebsiteUrl;
    return Scaffold(
      appBar: AppBar(title: const Text('Support Jariya')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Icon(Icons.volunteer_activism, size: 56, color: context.jariya.accent),
          const SizedBox(height: 12),
          Text('Jariya is a waqf', style: t.headlineSmall, textAlign: TextAlign.center),
          const SizedBox(height: 12),
          const Text(
            'A waqf is a charitable endowment: something given once, for the sake of Allah, '
            'that keeps benefiting people. Jariya is named after sadaqah jariyah, the '
            'charity whose reward continues.\n\n'
            'Alameen Foundation, a nonprofit in Nigeria, runs Jariya as a waqf. That means:\n'
            '• it is free, forever\n'
            '• there are no ads and no paywalls\n'
            '• your data is never sold',
          ),
          const SizedBox(height: 16),
          Text('How you can help', style: t.titleMedium),
          const SizedBox(height: 8),
          const Text(
            '• Make dua for everyone who built and supports Jariya.\n'
            '• Share Jariya with your family, masjid and madrasa.\n'
            '• Tell us what would help you learn better.\n'
            '• Learn more about Alameen Foundation and its work on our website.',
          ),
          const SizedBox(height: 20),
          FilledButton.icon(
            icon: const Icon(Icons.open_in_new),
            label: const Text(
              'Visit the Alameen Foundation website',
              maxLines: 2,
              textAlign: TextAlign.center,
            ),
            onPressed: () => ref.read(linkOpenerProvider)(Uri.parse(website)),
          ),
          const SizedBox(height: 8),
          Text(
            'Opens in your web browser. Jariya has no in-app payments.',
            style: t.bodySmall,
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }
}

final privacyPolicyProvider = FutureProvider<String>(
  (_) => rootBundle.loadString('assets/legal/privacy_policy.md'),
);

class PrivacyPolicyScreen extends ConsumerWidget {
  const PrivacyPolicyScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final text = ref.watch(privacyPolicyProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Privacy policy')),
      body: text.when(
        data: (s) =>
            SingleChildScrollView(padding: const EdgeInsets.all(20), child: SimpleMarkdown(s)),
        loading: () => const ShimmerList(),
        error: (_, _) => const Center(child: Text('Could not load the privacy policy.')),
      ),
    );
  }
}

class AboutCreditsScreen extends StatelessWidget {
  const AboutCreditsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('About & credits')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text('Jariya', style: t.headlineSmall),
          const Text('A free Quran learning app by Alameen Foundation. Version 0.1.0.'),
          const SizedBox(height: 20),
          Text('Quran content', style: t.titleMedium),
          const SizedBox(height: 4),
          const Text(
            'Quran text, translations, tafsir, Quran Foundation recitations and word-by-word '
            'data are provided by Quran Foundation (quran.foundation) through its Content APIs. '
            'Jariya shows this content exactly as provided. Additional verse-by-verse recitations '
            'are streamed from AlQuranCloud / Islamic Network (alquran.cloud) for educational '
            'use. Recordings remain copyrighted by their reciters; AlQuranCloud terms apply, '
            'and removal requests are honored. Whole-surah recitations are streamed from '
            'mp3quran.net, with word timings from quran-word-align by Voltaro Studio (CC BY 4.0). '
            'The English translation read aloud is Sahih International, recited by Ibrahim Walk, '
            'with audio from everyayah.com.',
          ),
          const SizedBox(height: 20),
          Text('Fonts', style: t.titleMedium),
          const SizedBox(height: 4),
          const Text(
            'Quran script: Amiri Quran by Khaled Hosny and the Amiri Quran Project Authors. '
            'Headings: Sora by the Sora Project Authors. Text: Inter by Rasmus Andersson. '
            'Arabic interface: Noto Kufi Arabic by the Noto Project Authors. '
            'All fonts are under the SIL Open Font License 1.1.',
          ),
          const SizedBox(height: 20),
          Text('Translations and reciters', style: t.titleMedium),
          const SizedBox(height: 4),
          const Text(
            'Each translation and recitation belongs to its translator or reciter, and is '
            'named where it is shown. Quran Foundation and AlQuranCloud/Islamic Network sources '
            'are identified in the reciter picker.',
          ),
          const SizedBox(height: 20),
          Text('Root and grammar data', style: t.titleMedium),
          const SizedBox(height: 4),
          const Text(
            'Word roots and grammatical forms come from the Quranic Arabic Corpus '
            '(corpus.quran.com), © Kais Dukes, under the GNU General Public License. '
            'This data is shown unmodified.',
          ),
          const SizedBox(height: 20),
          Text('Recitation model', style: t.titleMedium),
          const SizedBox(height: 4),
          const Text(
            'Following your recitation uses the tajweed-v2 speech model by Hisnlabs, under the '
            'Apache License 2.0, with its licence shipped in the app. It builds on '
            'tarteel-ai/whisper-base-ar-quran (Apache-2.0) and obadx/muaalem-model-v3_2 (MIT). '
            'It runs with ONNX Runtime by Microsoft, MIT License; the notices for the third-party code it '
            'contains (protobuf, abseil, ONNX, flatbuffers and others) ship with it. The expected sounds of each '
            'word were made from the Tanzil Quran text (tanzil.net, Creative Commons Attribution '
            '3.0) using quran-transcript (MIT, with its bundled Tanzil text under CC BY 3.0), and '
            'the audio features use the filter bank from faster-whisper (MIT).',
          ),
          const SizedBox(height: 20),
          NoorButton(
            kind: NoorButtonKind.secondary,
            onPressed: () => showLicensePage(
              context: context,
              applicationName: 'Jariya',
              applicationVersion: '0.1.0',
            ),
            label: 'Open-source licences',
          ),
        ],
      ),
    );
  }
}

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(meProvider).value;
    final theme = ref.watch(themeSettingsProvider);
    final notifier = ref.read(themeSettingsProvider.notifier);
    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _Group(
            children: [
              _ChoiceRow<JariyaFamily>(
                title: 'Theme',
                value: theme.family,
                options: const {JariyaFamily.noor: 'Noor', JariyaFamily.nightGold: 'Night & Gold'},
                onChanged: notifier.setFamily,
              ),
              _ChoiceRow<Appearance>(
                title: 'Appearance',
                value: theme.appearance,
                options: const {
                  Appearance.system: 'System',
                  Appearance.light: 'Light',
                  Appearance.dark: 'Dark',
                },
                onChanged: notifier.setAppearance,
              ),
              SwitchListTile(
                title: const Text('Reduce glass effects'),
                value: theme.reduceGlass,
                onChanged: notifier.setReduceGlass,
              ),
            ],
          ),
          const SizedBox(height: 16),
          _Group(
            children: [
              ListTile(
                leading: const Icon(Icons.tune),
                title: const Text('Reading & audio'),
                subtitle: const Text('Translation, reciter, text size'),
                onTap: () => showReaderSettings(context),
              ),
              ListTile(
                leading: const Icon(Icons.cleaning_services_outlined),
                title: const Text('Clear downloaded content'),
                subtitle: const Text('Quran content is kept for at most 7 days'),
                onTap: () async {
                  await ref.read(responseCacheProvider).clear();
                  if (context.mounted) {
                    ScaffoldMessenger.of(context)
                        .showSnackBar(const SnackBar(content: Text('Downloaded content cleared')));
                  }
                },
              ),
            ],
          ),
          if (me?.account != null) ...[
            const SizedBox(height: 24),
            const Padding(
              padding: EdgeInsets.only(left: 4, bottom: 8),
              child: SectionLabel('Your data'),
            ),
            _Group(
              children: [
                ListTile(
                  leading: const Icon(Icons.download_outlined),
                  title: const Text('Download my data'),
                  onTap: () => _export(context, ref),
                ),
                if (me!.consent == ConsentStatus.confirmed)
                  ListTile(
                    leading: const Icon(Icons.child_care),
                    title: const Text('Withdraw parental consent'),
                    subtitle: const Text('Deletes all child profiles and their progress'),
                    onTap: () => _confirm(
                      context,
                      title: 'Withdraw consent?',
                      body: 'All child profiles and their progress will be deleted.',
                      action: 'Withdraw',
                      run: () async {
                        await ref.read(accountRepositoryProvider).revokeConsent();
                        await ref.read(meProvider.notifier).refresh();
                      },
                    ),
                  ),
                ListTile(
                  leading: Icon(Icons.delete_forever, color: Theme.of(context).colorScheme.error),
                  title: const Text('Delete my account'),
                  subtitle: const Text('Deletes your login, all profiles and all progress'),
                  onTap: () => _confirm(
                    context,
                    title: 'Delete your account?',
                    body:
                        'This permanently deletes your account, every profile and all progress. '
                        'It cannot be undone.',
                    action: 'Delete everything',
                    run: () async {
                      await ref.read(accountRepositoryProvider).deleteAccount();
                      await ref.read(authServiceProvider).signOut();
                      ref.read(activeLearnerIdProvider.notifier).select(null);
                      ref.read(onboardingStatusProvider.notifier).set(OnboardingStatus.needed);
                    },
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _export(BuildContext context, WidgetRef ref) async {
    try {
      final data = await ref.read(accountRepositoryProvider).exportData();
      final json = const JsonEncoder.withIndent('  ').convert(data);
      if (!context.mounted) return;
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Your data'),
          content: SizedBox(
            width: double.maxFinite,
            child: SingleChildScrollView(child: SelectableText(json)),
          ),
          actions: [
            TextButton(
              onPressed: () => Clipboard.setData(ClipboardData(text: json)),
              child: const Text('Copy'),
            ),
            FilledButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Close')),
          ],
        ),
      );
    } on ApiException catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    }
  }

  Future<void> _confirm(
    BuildContext context, {
    required String title,
    required String body,
    required String action,
    required Future<void> Function() run,
  }) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(title),
        content: Text(body),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: Theme.of(dialogContext).colorScheme.error,
            ),
            onPressed: () => Navigator.pop(dialogContext, true),
            child: Text(action),
          ),
        ],
      ),
    );
    if (ok == true) await run();
  }
}

class _ChoiceRow<T> extends StatelessWidget {
  const _ChoiceRow({
    required this.title,
    required this.value,
    required this.options,
    required this.onChanged,
  });
  final String title;
  final T value;
  final Map<T, String> options;
  final ValueChanged<T> onChanged;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(title, style: Theme.of(context).textTheme.titleSmall),
        const SizedBox(height: 8),
        SizedBox(
          width: double.infinity,
          child: SegmentedButton<T>(
            showSelectedIcon: false,
            segments: [
              for (final e in options.entries) ButtonSegment(value: e.key, label: Text(e.value)),
            ],
            selected: {value},
            onSelectionChanged: (s) => onChanged(s.first),
          ),
        ),
      ],
    ),
  );
}

class _Group extends StatelessWidget {
  const _Group({required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => NoorCard(
    padding: const EdgeInsets.symmetric(vertical: 4),
    radius: NoorRadii.r20,
    child: Column(children: children),
  );
}
