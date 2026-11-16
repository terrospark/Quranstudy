import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/widgets.dart';

/// Shown on progress features when no learner profile is active.
class NeedsProfile extends StatelessWidget {
  const NeedsProfile({required this.feature, super.key});
  final String feature;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.person_add_alt, size: 48, color: context.jariya.accent),
          const SizedBox(height: 12),
          Text(
            'Create a free profile to use $feature. Your progress is kept private.',
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 12),
          NoorButton(
            onPressed: () => context.push('/onboarding'),
            label: 'Create a profile',
            expand: false,
          ),
        ],
      ),
    ),
  );
}
