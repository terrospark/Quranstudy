import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/motion.dart';

/// Text whose new value slides up from below over the old one.
class RollingNumber extends StatefulWidget {
  const RollingNumber({required this.text, this.style, super.key});

  final String text;
  final TextStyle? style;

  @override
  State<RollingNumber> createState() => _RollingNumberState();
}

class _RollingNumberState extends State<RollingNumber> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController.unbounded(vsync: this, value: 1);
  String? _old;

  @override
  void didUpdateWidget(RollingNumber old) {
    super.didUpdateWidget(old);
    if (old.text == widget.text) return;
    if (!motionOn(context)) {
      _old = null;
      return;
    }
    _old = old.text;
    _c.value = 0;
    unawaited(
      _c.animateWith(SpringSimulation(JariyaSprings.smooth, 0, 1, 0)).whenComplete(() {
        if (mounted) setState(() => _old = null);
      }),
    );
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final old = _old;
    if (old == null) return Text(widget.text, style: widget.style);
    return AnimatedBuilder(
      animation: _c,
      builder: (_, _) {
        final t = _c.value;
        return ClipRect(
          child: Stack(
            alignment: Alignment.center,
            children: [
              FractionalTranslation(
                translation: Offset(0, -t),
                child: Opacity(
                  opacity: (1 - t).clamp(0, 1),
                  child: Text(old, style: widget.style),
                ),
              ),
              FractionalTranslation(
                translation: Offset(0, 1 - t),
                child: Text(widget.text, style: widget.style),
              ),
            ],
          ),
        );
      },
    );
  }
}
