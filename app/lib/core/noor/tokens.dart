import 'package:flutter/painting.dart';

/// Noor design tokens (dark only).
abstract final class NoorColors {
  static const charcoal = Color(0xFF121212);
  static const surface = Color(0xFF1C1C1C);
  static const line = Color(0xFF2A2A2A);
  static const white = Color(0xFFF2F2F2);
  static const sky = Color(0xFF8AB4F8);
  static const silver = Color(0xFFD4D4D4);
  static const grey = Color(0xFFA3A3A3);

  /// Glass: white 5% fill with a white 8% hairline.
  static const glassFill = Color(0x0DFFFFFF);
  static const glassLine = Color(0x14FFFFFF);
}

abstract final class NoorRadii {
  static const double r14 = 14;
  static const double r16 = 16;
  static const double r20 = 20;
  static const double r24 = 24;
  static const double r32 = 32;
}

abstract final class NoorMotion {
  static const highlight = Duration(milliseconds: 600);
}

abstract final class NoorFonts {
  static const sora = 'Sora';
  static const inter = 'Inter';
  static const kufi = 'NotoKufiArabic';
}
