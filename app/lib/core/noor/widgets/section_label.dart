import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';

/// Small uppercase caption above a group.
class SectionLabel extends StatelessWidget {
  const SectionLabel(this.text, {this.color, super.key});

  final String text;
  final Color? color;

  @override
  Widget build(BuildContext context) => Text(
    text.toUpperCase(),
    style: TextStyle(
      fontFamily: NoorFonts.inter,
      fontWeight: FontWeight.w500,
      fontSize: 12,
      letterSpacing: 1.4,
      color: color ?? context.jariya.muted,
    ),
  );
}
