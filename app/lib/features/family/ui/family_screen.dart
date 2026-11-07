import 'package:flutter/material.dart';
import 'package:jariya/features/account/ui/profile_button.dart';

/// Placeholder; replaced by the real Family screen.
class FamilyScreen extends StatelessWidget {
  const FamilyScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Family'), actions: const [ProfileButton()]),
  );
}
