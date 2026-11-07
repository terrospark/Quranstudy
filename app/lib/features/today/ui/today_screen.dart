import 'package:flutter/material.dart';
import 'package:jariya/features/account/ui/profile_button.dart';

/// Placeholder; replaced by the real Today screen.
class TodayScreen extends StatelessWidget {
  const TodayScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Today'), actions: const [ProfileButton()]),
  );
}
