import 'package:flutter/material.dart';
import 'package:jariya/core/theme/app_theme.dart';

/// Renders Quran text exactly as received from the Quran Foundation API.
///
/// The text is never altered: no trimming, normalisation or re-encoding.
/// It is always laid out right-to-left with the bundled Uthmani font.
class QuranText extends StatelessWidget {
  const QuranText(
    this.text, {
    super.key,
    this.fontSize = 28,
    this.textAlign = TextAlign.right,
    this.color,
  });

  final String text;
  final double fontSize;
  final TextAlign textAlign;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Text(
        text,
        textAlign: textAlign,
        textDirection: TextDirection.rtl,
        locale: const Locale('ar'),
        style: TextStyle(
          fontFamily: quranFontFamily,
          fontSize: fontSize,
          height: 1.9,
          color: color,
        ),
      ),
    );
  }
}
