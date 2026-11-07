import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/features/account/domain/account_state.dart';

/// App-bar button showing the active profile; opens the profile switcher.
class ProfileButton extends ConsumerWidget {
  const ProfileButton({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final learner = ref.watch(activeLearnerProvider);
    return IconButton(
      tooltip: learner == null ? 'Profiles' : 'Profile: ${learner.nickname}',
      onPressed: () => context.push('/profiles'),
      icon: CircleAvatar(
        radius: 14,
        child: learner == null
            ? const Icon(Icons.person_outline, size: 18)
            : Text(learner.nickname.characters.first.toUpperCase()),
      ),
    );
  }
}
