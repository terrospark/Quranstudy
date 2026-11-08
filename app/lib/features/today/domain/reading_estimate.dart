import 'dart:math';

/// Minutes to read [remainingWords] at about 40 words a minute (at least 1).
int readingMinutes(int remainingWords) => max(1, (remainingWords / 40).ceil());
