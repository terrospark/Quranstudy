import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/widgets/async_view.dart';
import 'package:jariya/core/widgets/parent_gate.dart';
import 'package:jariya/features/account/data/account_repository.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_models.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/onboarding/domain/onboarding.dart';

/// Switch between learner profiles on this device (e.g. a parent and their children).
class ProfilesScreen extends ConsumerWidget {
  const ProfilesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final meAsync = ref.watch(meProvider);
    final active = ref.watch(activeLearnerProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Profiles')),
      body: AsyncView<MeState?>(
        value: meAsync,
        onRetry: () => ref.read(meProvider.notifier).refresh(),
        builder: (me) {
          if (me == null) {
            return Center(
              child: NoorButton(
                onPressed: () => context.push('/onboarding'),
                label: 'Sign in or create an account',
                expand: false,
              ),
            );
          }
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              for (final l in me.learners)
                NoorCard(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  radius: NoorRadii.r20,
                  glow: l.id == active?.id,
                  child: ListTile(
                    leading: CircleAvatar(
                      backgroundColor: context.jariya.glassTop,
                      foregroundColor: context.jariya.soft,
                      child: Icon(l.isChild ? Icons.child_care : Icons.person),
                    ),
                    title: Text(l.nickname),
                    subtitle: Text(l.isChild ? 'Child · ${l.ageBand.label}' : 'You'),
                    selected: l.id == active?.id,
                    selectedColor: context.jariya.accent,
                    trailing: l.id == active?.id ? const Icon(Icons.check) : null,
                    onTap: () => switchToLearner(context, ref, l),
                    onLongPress: l.isChild ? () => _confirmDelete(context, ref, l) : null,
                  ),
                ),
              const SizedBox(height: 8),
              const Divider(),
              if (!me.learners.any((l) => !l.isChild))
                ListTile(
                  leading: const Icon(Icons.person_add_alt),
                  title: const Text('Add my own profile'),
                  onTap: () => context.push('/profiles/add?kind=self'),
                ),
              ListTile(
                leading: const Icon(Icons.child_care),
                title: const Text('Add a child'),
                subtitle: me.consent == ConsentStatus.confirmed
                    ? null
                    : const Text('Requires parental consent by email'),
                onTap: () async {
                  if (!await showParentGate(context) || !context.mounted) return;
                  await context.push(
                    me.consent == ConsentStatus.confirmed ? '/profiles/add?kind=child' : '/consent',
                  );
                },
              ),
              ListTile(
                leading: const Icon(Icons.logout),
                title: const Text('Sign out'),
                onTap: () async {
                  await ref.read(authServiceProvider).signOut();
                  ref.read(activeLearnerIdProvider.notifier).select(null);
                  ref.read(onboardingStatusProvider.notifier).set(OnboardingStatus.needed);
                  if (context.mounted) context.go('/onboarding');
                },
              ),
              Padding(
                padding: const EdgeInsets.all(16),
                child: Text(
                  'Tip: long-press a child profile to delete it.',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  Future<void> _confirmDelete(BuildContext context, WidgetRef ref, Learner l) async {
    if (!await showParentGate(context) || !context.mounted) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text('Delete ${l.nickname}?'),
        content: const Text(
          'This deletes the profile and all of its progress. It cannot be undone.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    await ref.read(accountRepositoryProvider).deleteLearner(l.id);
    await ref.read(meProvider.notifier).refresh();
  }
}

/// Switching away from a child-mode profile requires the parent gate.
Future<void> switchToLearner(BuildContext context, WidgetRef ref, Learner target) async {
  final current = ref.read(activeLearnerProvider);
  if (current?.id == target.id) return;
  if ((current?.childMode ?? false) && !await showParentGate(context)) return;
  ref.read(activeLearnerIdProvider.notifier).select(target.id);
  if (context.mounted) context.go('/'); // the landing redirect picks Today, Read or child mode
}

class AddLearnerScreen extends ConsumerStatefulWidget {
  const AddLearnerScreen({required this.kind, super.key});
  final String kind;

  @override
  ConsumerState<AddLearnerScreen> createState() => _AddLearnerScreenState();
}

class _AddLearnerScreenState extends ConsumerState<AddLearnerScreen> {
  final _nickname = TextEditingController();
  AgeBand _age = AgeBand.under13;
  ReadingLevel _level = ReadingLevel.cannotRead;
  LearningGoal _goal = LearningGoal.learnToRead;
  String? _error;
  bool _saving = false;

  bool get _child => widget.kind == 'child';

  @override
  void dispose() {
    _nickname.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final name = _nickname.text.trim();
    if (name.isEmpty) {
      setState(() => _error = 'Please enter a nickname');
      return;
    }
    setState(() => _saving = true);
    try {
      final created = await ref
          .read(accountRepositoryProvider)
          .createLearner(
            NewLearner(
              kind: widget.kind,
              nickname: name,
              ageBand: _child ? _age : AgeBand.adult,
              level: _level,
              goal: _goal,
            ),
          );
      await ref.read(meProvider.notifier).refresh();
      if (!_child) ref.read(activeLearnerIdProvider.notifier).select(created.id);
      if (mounted) context.pop();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_child ? 'Add a child' : 'Add my profile')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(
            controller: _nickname,
            maxLength: 30,
            decoration: InputDecoration(
              labelText: 'Nickname',
              helperText: _child ? 'Please do not use their full name' : null,
              errorText: _error,
            ),
          ),
          if (_child) ...[
            const SizedBox(height: 8),
            SegmentedButton<AgeBand>(
              segments: const [
                ButtonSegment(value: AgeBand.under13, label: Text('Under 13')),
                ButtonSegment(value: AgeBand.teen, label: Text('13–17')),
              ],
              selected: {_age},
              onSelectionChanged: (s) => setState(() => _age = s.first),
            ),
          ],
          const SizedBox(height: 16),
          DropdownButtonFormField<ReadingLevel>(
            initialValue: _level,
            decoration: const InputDecoration(labelText: 'Reading level'),
            items: [
              for (final l in ReadingLevel.values) DropdownMenuItem(value: l, child: Text(l.label)),
            ],
            onChanged: (v) => setState(() => _level = v ?? _level),
          ),
          const SizedBox(height: 16),
          DropdownButtonFormField<LearningGoal>(
            initialValue: _goal,
            decoration: const InputDecoration(labelText: 'Main goal'),
            items: [
              for (final g in LearningGoal.values) DropdownMenuItem(value: g, child: Text(g.label)),
            ],
            onChanged: (v) => setState(() => _goal = v ?? _goal),
          ),
          const SizedBox(height: 24),
          NoorButton(
            onPressed: _saving ? null : () => unawaited(_save()),
            label: _saving ? 'Saving…' : 'Save',
          ),
        ],
      ),
    );
  }
}
