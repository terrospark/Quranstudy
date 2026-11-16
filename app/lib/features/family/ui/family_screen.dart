import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/large_title.dart';
import 'package:jariya/core/jariya/tab_bar.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/widgets/async_view.dart';
import 'package:jariya/core/widgets/parent_gate.dart';
import 'package:jariya/features/account/domain/account_models.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/account/ui/profile_button.dart';
import 'package:jariya/features/account/ui/profiles_screen.dart';
import 'package:jariya/features/family/domain/family_providers.dart';

/// Every learner profile on the account, with progress, plus add-a-child and Learn.
class FamilyScreen extends ConsumerWidget {
  const FamilyScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final meAsync = ref.watch(meProvider);
    final active = ref.watch(activeLearnerProvider);
    final t = Theme.of(context).textTheme;
    return LargeTitleScaffold(
      title: 'Family',
      actions: const [ProfileButton()],
      onRefresh: () => ref.read(meProvider.notifier).refresh(),
      slivers: [
        SliverPadding(
          padding: EdgeInsets.fromLTRB(20, 8, 20, shellBottomInset(context)),
          sliver: _body(context, ref, meAsync, active, t),
        ),
      ],
    );
  }

  Widget _body(
    BuildContext context,
    WidgetRef ref,
    AsyncValue<MeState?> meAsync,
    Learner? active,
    TextTheme t,
  ) {
    return SliverAsyncView<MeState?>(
      value: meAsync,
      onRetry: () => ref.read(meProvider.notifier).refresh(),
      builder: (me) {
        if (me == null) {
          return SliverToBoxAdapter(
            child: NoorCard(
              onTap: () => context.push('/onboarding'),
              child: Text('Create a family account', style: t.titleMedium),
            ),
          );
        }
        return SliverList.list(
          children: [
            for (final l in me.learners) ...[
              _LearnerCard(learner: l, active: l.id == active?.id),
              const SizedBox(height: 12),
            ],
            const SizedBox(height: 4),
            NoorButton(
              label: 'Add a child',
              kind: NoorButtonKind.secondary,
              icon: Icons.child_care,
              onPressed: () async {
                if (!await showParentGate(context) || !context.mounted) return;
                await context.push(
                  me.consent == ConsentStatus.confirmed ? '/profiles/add?kind=child' : '/consent',
                );
              },
            ),
            const SizedBox(height: 16),
            NoorCard(
              onTap: () => context.push('/learn'),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Learn to read', style: t.titleMedium),
                        const SizedBox(height: 4),
                        Text('Short lessons on the Arabic letters.', style: t.bodySmall),
                      ],
                    ),
                  ),
                  const Icon(Icons.arrow_forward),
                ],
              ),
            ),
          ],
        );
      },
    );
  }
}

class _LearnerCard extends ConsumerWidget {
  const _LearnerCard({required this.learner, required this.active});
  final Learner learner;
  final bool active;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = Theme.of(context).textTheme;
    final summary = ref.watch(learnerSummaryProvider(learner.id));
    final stats = summary.when(
      data: (s) => '${s.stars} stars · ${s.streak}-day streak',
      error: (_, _) => 'Progress unavailable',
      loading: () => null,
    );
    return NoorCard(
      glow: active,
      onTap: active ? null : () => switchToLearner(context, ref, learner),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(learner.nickname, style: t.titleMedium),
                const SizedBox(height: 4),
                Text(
                  learner.isChild ? 'Child · ${learner.ageBand.label}' : 'You',
                  style: t.bodySmall,
                ),
                if (stats != null) ...[
                  const SizedBox(height: 4),
                  Text(stats, style: t.bodySmall?.copyWith(color: context.jariya.soft)),
                ],
              ],
            ),
          ),
          if (active) Icon(Icons.check, color: context.jariya.accent),
        ],
      ),
    );
  }
}
