import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/dates.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/widgets/async_view.dart';
import 'package:jariya/core/widgets/needs_profile.dart';
import 'package:jariya/features/account/ui/profile_button.dart';
import 'package:jariya/features/wird/domain/wird_controller.dart';
import 'package:jariya/features/wird/domain/wird_models.dart';

class WirdScreen extends ConsumerWidget {
  const WirdScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final wird = ref.watch(wirdControllerProvider);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Daily wird'),
        actions: [
          if (wird.value?.settings != null)
            IconButton(
              tooltip: 'Change daily portion',
              icon: const Icon(Icons.edit_outlined),
              onPressed: () => showWirdSetup(context, wird.value!.settings),
            ),
          const ProfileButton(),
        ],
      ),
      body: AsyncView<WirdState?>(
        value: wird,
        onRetry: () => ref.invalidate(wirdControllerProvider),
        builder: (state) {
          if (state == null) return const NeedsProfile(feature: 'a daily wird');
          if (state.settings == null) return const _SetupPrompt();
          return _WirdToday(state: state);
        },
      ),
    );
  }
}

class _SetupPrompt extends StatelessWidget {
  const _SetupPrompt();

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.wb_twilight, size: 56),
          const SizedBox(height: 12),
          Text('Set a daily portion', style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 8),
          const Text(
            'Small and steady is best. Missing one day will not break your streak.',
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: () => showWirdSetup(context, null),
            child: const Text('Set my wird'),
          ),
        ],
      ),
    ),
  );
}

class _WirdToday extends ConsumerWidget {
  const _WirdToday({required this.state});
  final WirdState state;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = state.settings!;
    final t = Theme.of(context).textTheme;
    final ctrl = ref.read(wirdControllerProvider.notifier);
    final steps = s.unit == WirdUnit.pages ? [1, 2] : [1, 5, 10];
    // Ayah and page wirds are read in the reader, ayah by ayah; logging counts is only for
    // minutes, or when today's passage could not be loaded.
    final portion = s.unit == WirdUnit.minutes ? null : state.portion;
    final completed = state.today.completed || (portion != null && portion.remaining == 0);
    final nextKey = portion?.keys.where((k) => !portion.isDone(k)).firstOrNull;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        NoorCard(
          child: Column(
            children: [
              SizedBox.square(
                dimension: 140,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    CustomPaint(
                      painter: _RingPainter(
                        value: portion == null
                            ? state.progress
                            : portion.total == 0
                            ? 0
                            : portion.done.length / portion.total,
                        track: context.jariya.glassEdge,
                        color: context.jariya.accent,
                      ),
                    ),
                    Center(
                      child: completed
                          ? const Icon(Icons.check_circle, size: 56)
                          : Text(
                              portion == null
                                  ? '${state.today.amountDone}/${s.amount}'
                                  : '${portion.done.length}/${portion.total}',
                              style: t.headlineSmall,
                            ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Text(
                completed
                    ? 'MashaAllah, today’s wird is done.'
                    : 'Today: ${s.amount} ${s.unit.label}',
                style: t.titleMedium,
              ),
              const SizedBox(height: 12),
              if (portion != null) ...[
                if (!completed) ...[
                  Text('${portion.remaining} ayat left', style: t.bodySmall),
                  const SizedBox(height: 12),
                ],
                if (nextKey != null)
                  NoorButton(
                    label: 'Continue reading',
                    trailingIcon: Icons.arrow_forward,
                    onPressed: () => context.go(_readerPath(nextKey)),
                  )
                else if (portion.keys.isNotEmpty)
                  NoorButton(
                    label: 'Read more',
                    kind: NoorButtonKind.secondary,
                    onPressed: () => context.go(_readerPath(portion.keys.last)),
                  ),
              ] else
                Wrap(
                  spacing: 8,
                  children: [
                    for (final n in steps)
                      OutlinedButton(
                        onPressed: () => ctrl.log(n),
                        child: Text('+$n ${s.unit.label}'),
                      ),
                    if (state.today.amountDone > 0)
                      TextButton(onPressed: () => ctrl.log(-1), child: const Text('Undo 1')),
                  ],
                ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        _StreakCard(streak: state.streak),
        const SizedBox(height: 12),
        const _CalendarStrip(),
        if (s.reminderTime != null)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Text('Gentle reminder daily at ${s.reminderTime}', textAlign: TextAlign.center),
          ),
      ],
    );
  }
}

String _readerPath(String key) {
  final p = key.split(':');
  return '/read/surah/${p[0]}?verse=${p[1]}';
}

class _StreakCard extends StatelessWidget {
  const _StreakCard({required this.streak});
  final StreakInfo streak;

  @override
  Widget build(BuildContext context) {
    return NoorCard(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: ListTile(
        leading: Icon(Icons.local_fire_department, size: 36, color: context.jariya.accent),
        title: Text('${streak.current}-day streak'),
        subtitle: Text(
          streak.graceUsedOn != null && !streak.graceAvailable
              ? 'A missed day was forgiven. Keep going! (Best: ${streak.longest})'
              : 'Missing one day is forgiven. (Best: ${streak.longest})',
        ),
      ),
    );
  }
}

class _CalendarStrip extends ConsumerWidget {
  const _CalendarStrip();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final history = ref.watch(wirdHistoryProvider).value ?? const {};
    final today = ref.read(clockProvider)();
    return NoorCard(
      padding: const EdgeInsets.all(16),
      child: Wrap(
        spacing: 4,
        runSpacing: 4,
        children: [
          for (var i = 34; i >= 0; i--)
            Builder(
              builder: (_) {
                final day = isoDate(today.subtract(Duration(days: i)));
                final done = history[day] ?? false;
                return Tooltip(
                  message: day,
                  child: Container(
                    width: 18,
                    height: 18,
                    decoration: BoxDecoration(
                      color: done ? context.jariya.accent : context.jariya.glassEdge,
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
                );
              },
            ),
        ],
      ),
    );
  }
}

Future<void> showWirdSetup(BuildContext context, WirdSettings? current) =>
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => WirdSetupSheet(current: current),
    );

class WirdSetupSheet extends ConsumerStatefulWidget {
  const WirdSetupSheet({this.current, super.key});
  final WirdSettings? current;

  @override
  ConsumerState<WirdSetupSheet> createState() => _WirdSetupSheetState();
}

class _WirdSetupSheetState extends ConsumerState<WirdSetupSheet> {
  late WirdUnit _unit = widget.current?.unit ?? WirdUnit.ayahs;
  late int _amount = widget.current?.amount ?? 5;
  late String? _reminder = widget.current?.reminderTime;
  bool _saving = false;

  int get _max => switch (_unit) {
    WirdUnit.ayahs => 300,
    WirdUnit.pages => 40,
    WirdUnit.minutes => 120,
  };

  Future<void> _pickTime() async {
    final parts = (_reminder ?? '06:00').split(':').map(int.parse).toList();
    final picked = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: parts[0], minute: parts[1]),
    );
    if (picked != null) {
      setState(() {
        _reminder =
            '${picked.hour.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')}';
      });
    }
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await ref
          .read(wirdControllerProvider.notifier)
          .saveSettings(
            WirdSettings(
              unit: _unit,
              amount: _amount.clamp(1, _max),
              reminderTime: _reminder,
              timezone: widget.current?.timezone ?? 'Africa/Lagos',
            ),
          );
      if (mounted) Navigator.of(context).pop();
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('My daily wird', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 12),
          SegmentedButton<WirdUnit>(
            segments: [
              for (final u in WirdUnit.values) ButtonSegment(value: u, label: Text(u.label)),
            ],
            selected: {_unit},
            onSelectionChanged: (s) => setState(() {
              _unit = s.first;
              _amount = _amount.clamp(1, _max);
            }),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              IconButton(
                onPressed: _amount > 1 ? () => setState(() => _amount--) : null,
                icon: const Icon(Icons.remove_circle_outline),
              ),
              Expanded(
                child: Text(
                  '$_amount ${_unit.label} a day',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              IconButton(
                onPressed: _amount < _max ? () => setState(() => _amount++) : null,
                icon: const Icon(Icons.add_circle_outline),
              ),
            ],
          ),
          SwitchListTile(
            title: const Text('Gentle daily reminder'),
            subtitle: Text(_reminder ?? 'Off'),
            value: _reminder != null,
            onChanged: (on) => on ? _pickTime() : setState(() => _reminder = null),
          ),
          if (_reminder != null)
            TextButton(onPressed: _pickTime, child: const Text('Change reminder time')),
          const SizedBox(height: 8),
          FilledButton(onPressed: _saving ? null : _save, child: const Text('Save')),
        ],
      ),
    );
  }
}

/// A determinate progress ring (replaces the Material indicator).
class _RingPainter extends CustomPainter {
  _RingPainter({required this.value, required this.track, required this.color});

  final double value;
  final Color track;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    const w = 10.0;
    final rect = Offset.zero & size;
    final arc = rect.deflate(w / 2);
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = w
      ..strokeCap = StrokeCap.round;
    canvas
      ..drawArc(arc, 0, 6.2831853, false, paint..color = track)
      ..drawArc(arc, -1.5707963, 6.2831853 * value.clamp(0, 1), false, paint..color = color);
  }

  @override
  bool shouldRepaint(_RingPainter old) =>
      old.value != value || old.track != track || old.color != color;
}
