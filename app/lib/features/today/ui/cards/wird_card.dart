import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';
import 'package:jariya/features/today/domain/wird_estimate.dart';
import 'package:jariya/features/wird/domain/wird_controller.dart';
import 'package:jariya/features/wird/domain/wird_models.dart';

String _readerPath(String key) {
  final p = key.split(':');
  return '/read/surah/${p[0]}?verse=${p[1]}';
}

/// Today's wird: the passage and a way into it, or a count when there is no passage.
class WirdCard extends ConsumerWidget {
  const WirdCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final wird = ref.watch(wirdControllerProvider);
    final state = wird.value;
    if (wird.isLoading && state == null) return const SizedBox(height: 168);
    if (state == null) {
      return NoorCard(
        child: wird.hasError
            ? _TryAgain(onRetry: () => ref.invalidate(wirdControllerProvider))
            : const SizedBox.shrink(),
      );
    }
    final settings = state.settings;
    if (settings == null) {
      return NoorCard(
        onTap: () => context.push('/wird'),
        child: Row(
          children: [
            const Expanded(child: _Heading('Set a daily wird')),
            NoorButton(
              label: 'Set up',
              expand: false,
              kind: NoorButtonKind.secondary,
              onPressed: () => context.push('/wird'),
            ),
          ],
        ),
      );
    }
    final portion = state.portion;
    return NoorCard(
      glow: true,
      child: portion == null
          ? _CountView(state: state, settings: settings)
          : _PortionView(portion: portion),
    );
  }
}

class _Heading extends StatelessWidget {
  const _Heading(this.text);
  final String text;

  @override
  Widget build(BuildContext context) =>
      Semantics(button: true, child: Text(text, style: Theme.of(context).textTheme.titleMedium));
}

class _PortionView extends ConsumerWidget {
  const _PortionView({required this.portion});
  final WirdPortion portion;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final chapters = ref.watch(chaptersProvider).value ?? const [];
    String point(String key) {
      final p = key.split(':');
      final id = int.tryParse(p[0]);
      final name = chapters.where((c) => c.id == id).map((c) => c.nameSimple).firstOrNull;
      return '${name ?? 'Surah ${p[0]}'} $key';
    }

    final from = portion.keys.isEmpty ? portion.from : portion.keys.first;
    final to = portion.keys.isEmpty ? portion.to : portion.keys.last;
    final fromChapter = from.split(':').first;
    final toChapter = to.split(':').first;
    final title = from == to
        ? point(from)
        : fromChapter == toChapter
        ? '${point(from)}–${to.split(':').last}'
        : '${point(from)} – ${point(to)}';

    final finished = portion.remaining == 0;
    final nextKey = portion.keys.where((k) => !portion.isDone(k)).firstOrNull ?? to;
    final minutes = ref.watch(wirdRemainingMinutesProvider);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            ProgressRing(
              value: portion.total == 0 ? 0 : portion.done.length / portion.total,
              label: '${portion.done.length}/${portion.total}',
            ),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const SectionLabel("Today's wird"),
                  const SizedBox(height: 4),
                  Text(
                    finished ? "Today's wird is done" : title,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    finished ? title : '${portion.remaining} ayat left · ${estimateLabel(minutes)}',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
              ),
            ),
            const _EditWird(),
          ],
        ),
        const SizedBox(height: 16),
        if (finished)
          NoorButton(
            label: 'Read more',
            kind: NoorButtonKind.secondary,
            onPressed: () => context.go(_readerPath(to)),
          )
        else
          NoorButton(
            label: 'Continue reading',
            trailingIcon: Icons.arrow_forward,
            onPressed: () => context.go(_readerPath(nextKey)),
          ),
      ],
    );
  }
}

/// Count of what has been read, for minutes wirds and when the passage is unavailable.
class _CountView extends ConsumerWidget {
  const _CountView({required this.state, required this.settings});
  final WirdState state;
  final WirdSettings settings;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ctrl = ref.read(wirdControllerProvider.notifier);
    final unavailable = state.portionError != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            ProgressRing(
              value: state.progress,
              label: '${state.today.amountDone}/${settings.amount}',
            ),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const SectionLabel("Today's wird"),
                  const SizedBox(height: 4),
                  Text(
                    state.today.completed
                        ? "Today's wird is done"
                        : '${settings.amount} ${settings.unit.label} today',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  if (unavailable) ...[
                    const SizedBox(height: 4),
                    Text(
                      "Couldn't load today's passage.",
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ],
              ),
            ),
            const _EditWird(),
          ],
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            for (final n in [1, 5]) ...[
              Expanded(
                child: NoorButton(
                  label: '+$n',
                  kind: NoorButtonKind.secondary,
                  onPressed: () => ctrl.log(n),
                ),
              ),
              if (n == 1) const SizedBox(width: 12),
            ],
          ],
        ),
        if (unavailable) ...[
          const SizedBox(height: 12),
          _TryAgain(onRetry: () => ref.invalidate(wirdControllerProvider)),
        ],
      ],
    );
  }
}

/// Opens the wird screen, where the daily portion can be changed.
class _EditWird extends StatelessWidget {
  const _EditWird();

  @override
  Widget build(BuildContext context) => IconButton(
    tooltip: 'Edit daily wird',
    constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
    icon: const Icon(Icons.edit_outlined, size: 20),
    onPressed: () => context.push('/wird'),
  );
}

class _TryAgain extends StatelessWidget {
  const _TryAgain({required this.onRetry});
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => NoorButton(
    label: 'Try again',
    kind: NoorButtonKind.secondary,
    icon: Icons.refresh,
    onPressed: onRetry,
  );
}
