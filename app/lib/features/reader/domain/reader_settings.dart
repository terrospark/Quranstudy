import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/providers.dart';
import 'package:shared_preferences/shared_preferences.dart';

enum ReaderMode { verse, mushaf }

class ReaderSettings {
  const ReaderSettings({
    this.translationId = defaultTranslationId,
    this.reciterId = defaultReciterId,
    this.fontScale = 1.0,
    this.mode = ReaderMode.verse,
    this.showTranslation = true,
    this.playbackRate = 1.0,
  });

  /// Defaults (Saheeh International; Mishary Rashid Alafasy). The user can change
  /// both from lists loaded from Quran Foundation.
  static const defaultTranslationId = 20;
  static const defaultReciterId = 7;

  final int translationId;
  final int reciterId;
  final double fontScale;
  final ReaderMode mode;
  final bool showTranslation;
  final double playbackRate;

  ReaderSettings copyWith({
    int? translationId,
    int? reciterId,
    double? fontScale,
    ReaderMode? mode,
    bool? showTranslation,
    double? playbackRate,
  }) => ReaderSettings(
    translationId: translationId ?? this.translationId,
    reciterId: reciterId ?? this.reciterId,
    fontScale: fontScale ?? this.fontScale,
    mode: mode ?? this.mode,
    showTranslation: showTranslation ?? this.showTranslation,
    playbackRate: playbackRate ?? this.playbackRate,
  );
}

class ReaderSettingsNotifier extends Notifier<ReaderSettings> {
  static const _prefix = 'reader.';
  SharedPreferences get _prefs => ref.read(sharedPreferencesProvider);

  @override
  ReaderSettings build() {
    final p = ref.watch(sharedPreferencesProvider);
    return ReaderSettings(
      translationId:
          p.getInt('${_prefix}translationId') ??
          ReaderSettings.defaultTranslationId,
      reciterId:
          p.getInt('${_prefix}reciterId') ?? ReaderSettings.defaultReciterId,
      fontScale: p.getDouble('${_prefix}fontScale') ?? 1.0,
      mode:
          ReaderMode.values.asNameMap()[p.getString('${_prefix}mode')] ??
          ReaderMode.verse,
      showTranslation: p.getBool('${_prefix}showTranslation') ?? true,
      playbackRate: p.getDouble('${_prefix}playbackRate') ?? 1.0,
    );
  }

  void setTranslation(int id) {
    state = state.copyWith(translationId: id);
    unawaited(_prefs.setInt('${_prefix}translationId', id));
  }

  void setReciter(int id) {
    state = state.copyWith(reciterId: id);
    unawaited(_prefs.setInt('${_prefix}reciterId', id));
  }

  void setFontScale(double scale) {
    final s = scale.clamp(0.8, 2.0);
    state = state.copyWith(fontScale: s);
    unawaited(_prefs.setDouble('${_prefix}fontScale', s));
  }

  void setMode(ReaderMode mode) {
    state = state.copyWith(mode: mode);
    unawaited(_prefs.setString('${_prefix}mode', mode.name));
  }

  void setShowTranslation({required bool show}) {
    state = state.copyWith(showTranslation: show);
    unawaited(_prefs.setBool('${_prefix}showTranslation', show));
  }

  void setPlaybackRate(double rate) {
    final r = rate.clamp(0.5, 1.5);
    state = state.copyWith(playbackRate: r);
    unawaited(_prefs.setDouble('${_prefix}playbackRate', r));
  }
}

final readerSettingsProvider =
    NotifierProvider<ReaderSettingsNotifier, ReaderSettings>(
      ReaderSettingsNotifier.new,
    );
