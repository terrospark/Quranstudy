import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/large_title.dart';
import 'package:jariya/core/jariya/tab_bar.dart';
import 'package:jariya/core/noor/time_of_day.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/account/ui/profile_button.dart';
import 'package:jariya/features/today/ui/cards/learn_card.dart';
import 'package:jariya/features/today/ui/cards/memorize_card.dart';
import 'package:jariya/features/today/ui/cards/reflection_card.dart';
import 'package:jariya/features/today/ui/cards/streak_card.dart';
import 'package:jariya/features/today/ui/cards/daily_portion_card.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';

/// The learner's start screen: greeting, today's daily portion, streak, memorization and a reflection.
class TodayScreen extends ConsumerWidget {
  const TodayScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final band = dayBandAt(ref.watch(clockProvider)());
    final learner = ref.watch(activeLearnerProvider);
    final t = Theme.of(context).textTheme;
    const gap = SizedBox(height: 16);
    return LargeTitleScaffold(
      title: 'Today',
      background: Align(
        alignment: Alignment.topCenter,
        child: SizedBox(
          height: 280,
          width: double.infinity,
          child: DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [jariyaSkyTint(context.jariya, band), context.jariya.bg],
              ),
            ),
          ),
        ),
      ),
      leadingTitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SectionLabel(dayBandLabel(band), color: skyCaption(context.jariya)),
          const SizedBox(height: 4),
          Text('Assalamu alaikum', style: t.headlineSmall),
        ],
      ),
      actions: const [ProfileButton()],
      slivers: [
        SliverPadding(
          padding: EdgeInsets.fromLTRB(20, 12, 20, shellBottomInset(context)),
          sliver: SliverList.list(
            children: [
              if (learner == null)
                NoorCard(
                  onTap: () => context.push('/onboarding'),
                  child: Text('Create a profile', style: t.titleMedium),
                )
              else ...[
                const DailyPortionCard(),
                gap,
                const StreakCard(),
                gap,
                const MemorizeCard(),
                gap,
                const ReflectionCard(),
                gap,
                const LearnCard(),
              ],
            ],
          ),
        ),
      ],
    );
  }
}
