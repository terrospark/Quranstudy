import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/tab_bar.dart';
import 'package:jariya/core/noor/time_of_day.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/account/ui/profile_button.dart';
import 'package:jariya/features/today/ui/cards/learn_card.dart';
import 'package:jariya/features/today/ui/cards/memorize_card.dart';
import 'package:jariya/features/today/ui/cards/reflection_card.dart';
import 'package:jariya/features/today/ui/cards/streak_card.dart';
import 'package:jariya/features/today/ui/cards/wird_card.dart';
import 'package:jariya/features/wird/domain/wird_controller.dart';

/// The learner's start screen: greeting, today's wird, streak, memorization and a reflection.
class TodayScreen extends ConsumerWidget {
  const TodayScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final band = dayBandAt(ref.watch(clockProvider)());
    final learner = ref.watch(activeLearnerProvider);
    final t = Theme.of(context).textTheme;
    const gap = SizedBox(height: 16);
    return Scaffold(
      body: Stack(
        children: [
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            height: 280,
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
          SafeArea(
            child: ListView(
              padding: EdgeInsets.fromLTRB(20, 16, 20, shellBottomInset(context)),
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          SectionLabel(dayBandLabel(band)),
                          const SizedBox(height: 4),
                          Text('Assalamu alaikum', style: t.headlineSmall),
                        ],
                      ),
                    ),
                    const ProfileButton(),
                  ],
                ),
                const SizedBox(height: 24),
                if (learner == null)
                  NoorCard(
                    onTap: () => context.go('/onboarding'),
                    child: Text('Create a profile', style: t.titleMedium),
                  )
                else ...[
                  const WirdCard(),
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
      ),
    );
  }
}
