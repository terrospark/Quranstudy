import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/features/audio/data/audio_engine.dart';
import 'package:jariya/features/audio/domain/playback_plan.dart';
import 'package:jariya/features/audio/domain/word_timing.dart';
import 'package:jariya/features/reader/data/content_repository.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/reader/domain/reader_settings.dart';

enum AudioStatus { idle, loading, playing, paused, error }

class AudioState {
  const AudioState({
    this.status = AudioStatus.idle,
    this.items = const [],
    this.plan,
    this.chapter,
    this.speed = 1.0,
    this.errorMessage,
    this.currentWord,
  });

  final AudioStatus status;
  final List<AyahAudio> items;
  final PlaybackPlan? plan;
  final int? chapter;
  final double speed;
  final String? errorMessage;

  /// Position of the word being recited in the current ayah, when timings exist.
  final int? currentWord;

  String? get currentVerseKey {
    final p = plan;
    if (p == null || p.index >= items.length) return null;
    return items[p.index].verseKey;
  }

  bool get isActive => status == AudioStatus.playing || status == AudioStatus.loading;

  AudioState copyWith({
    AudioStatus? status,
    List<AyahAudio>? items,
    PlaybackPlan? plan,
    int? chapter,
    double? speed,
    String? errorMessage,
    int? currentWord,
    bool clearPlan = false,
    bool clearWord = false,
  }) => AudioState(
    status: status ?? this.status,
    items: items ?? this.items,
    plan: clearPlan ? null : (plan ?? this.plan),
    chapter: chapter ?? this.chapter,
    speed: speed ?? this.speed,
    errorMessage: errorMessage,
    currentWord: clearWord ? null : (currentWord ?? this.currentWord),
  );
}

final ayahAudioEngineProvider = Provider<AudioEngine>((ref) {
  final engine = JustAudioEngine();
  ref.onDispose(engine.dispose);
  return engine;
});

final wordAudioEngineProvider = Provider<AudioEngine>((ref) {
  final engine = JustAudioEngine();
  ref.onDispose(engine.dispose);
  return engine;
});

class AudioController extends Notifier<AudioState> {
  late AudioEngine _engine;
  StreamSubscription<void>? _sub;
  StreamSubscription<Duration>? _positionSub;

  @override
  AudioState build() {
    _engine = ref.watch(ayahAudioEngineProvider);
    _sub = _engine.completed.listen((_) => _onTrackCompleted());
    _positionSub = _engine.position.listen(_onPosition, onError: (_) {});
    ref.onDispose(() async {
      await _sub?.cancel();
      await _positionSub?.cancel();
    });
    return AudioState(speed: ref.read(readerSettingsProvider).playbackRate);
  }

  /// Play a surah (or part of it) with the user's chosen reciter.
  Future<void> playChapter(
    int chapter, {
    String? fromVerseKey,
    String? toVerseKey,
    int repeatEach = 1,
    bool loopRange = false,
  }) async {
    state = state.copyWith(status: AudioStatus.loading, chapter: chapter);
    try {
      final reciterId = ref.read(readerSettingsProvider).reciterId;
      final items = await ref.read(contentRepositoryProvider).chapterAudio(reciterId, chapter);
      if (items.isEmpty) {
        state = state.copyWith(status: AudioStatus.error, errorMessage: 'No audio available');
        return;
      }
      int indexOf(String? key, int fallback) {
        if (key == null) return fallback;
        final i = items.indexWhere((a) => a.verseKey == key);
        return i < 0 ? fallback : i;
      }

      final start = indexOf(fromVerseKey, 0);
      final end = indexOf(toVerseKey, items.length - 1);
      final plan = PlaybackPlan(
        length: items.length,
        rangeStart: start,
        rangeEnd: end < start ? start : end,
        index: start,
        repeatEach: repeatEach,
        loopRange: loopRange,
      );
      state = state.copyWith(items: items, plan: plan);
      await _engine.setSpeed(state.speed);
      await _playCurrent();
    } on Object catch (e) {
      state = state.copyWith(status: AudioStatus.error, errorMessage: '$e');
    }
  }

  /// Change repeat/loop settings while playing.
  void configure({int? repeatEach, bool? loopRange}) {
    final p = state.plan;
    if (p == null) return;
    state = state.copyWith(
      plan: p.copyWith(repeatEach: repeatEach, loopRange: loopRange),
    );
  }

  Future<void> pause() async {
    await _engine.pause();
    state = state.copyWith(status: AudioStatus.paused);
  }

  Future<void> resume() async {
    if (state.plan == null) return;
    await _engine.play();
    state = state.copyWith(status: AudioStatus.playing);
  }

  Future<void> stop() async {
    await _engine.stop();
    state = state.copyWith(status: AudioStatus.idle, clearPlan: true, clearWord: true);
  }

  Future<void> skipTo(String verseKey) async {
    final p = state.plan;
    if (p == null) return;
    final i = state.items.indexWhere((a) => a.verseKey == verseKey);
    if (i < 0) return;
    state = state.copyWith(plan: p.jumpTo(i));
    await _playCurrent();
  }

  /// Slow playback for learners: 0.5x to 1.0x (1.25x/1.5x allowed for revision).
  Future<void> setSpeed(double speed) async {
    final s = speed.clamp(0.5, 1.5);
    ref.read(readerSettingsProvider.notifier).setPlaybackRate(s);
    state = state.copyWith(speed: s);
    await _engine.setSpeed(s);
  }

  Future<void> _playCurrent() async {
    final p = state.plan;
    if (p == null) return;
    state = state.copyWith(status: AudioStatus.loading, clearWord: true);
    await _engine.load(state.items[p.index].url);
    await _engine.play();
    state = state.copyWith(status: AudioStatus.playing);
  }

  void _onPosition(Duration position) {
    final p = state.plan;
    if (p == null || p.index >= state.items.length) return;
    if (state.status != AudioStatus.playing && state.status != AudioStatus.paused) return;
    final word = wordAt(state.items[p.index].segments, position);
    if (word != state.currentWord) {
      state = state.copyWith(currentWord: word, clearWord: word == null);
    }
  }

  Future<void> _onTrackCompleted() async {
    final next = state.plan?.next();
    if (next == null) {
      state = state.copyWith(status: AudioStatus.idle, clearPlan: true, clearWord: true);
      return;
    }
    state = state.copyWith(plan: next);
    // Always reload, so a repeated ayah restarts from the beginning.
    await _playCurrent();
  }
}

final audioControllerProvider = NotifierProvider<AudioController, AudioState>(AudioController.new);

/// Plays one word's pronunciation (word-by-word study).
final wordAudioProvider = Provider<Future<void> Function(String url)>((ref) {
  final engine = ref.watch(wordAudioEngineProvider);
  return (url) async {
    await engine.load(url);
    await engine.play();
  };
});
