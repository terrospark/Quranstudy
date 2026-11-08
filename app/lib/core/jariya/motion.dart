import 'package:flutter/physics.dart';

/// Spring constants shared by every Jariya animation.
abstract final class JariyaSprings {
  static const SpringDescription snappy = SpringDescription(mass: 1, stiffness: 520, damping: 38);
  static const SpringDescription smooth = SpringDescription(mass: 1, stiffness: 320, damping: 30);
  static const SpringDescription gentle = SpringDescription(mass: 1, stiffness: 180, damping: 24);
}

/// Cross-fade used instead of motion when reduced motion is requested.
const jariyaFade = Duration(milliseconds: 200);
