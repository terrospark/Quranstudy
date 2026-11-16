import 'dart:async';

import 'package:just_audio/just_audio.dart';

/// Minimal audio interface so playback logic can be unit-tested without a device.
abstract class AudioEngine {
  Future<void> load(String url);
  Future<void> play();
  Future<void> pause();
  Future<void> stop();
  Future<void> setSpeed(double speed);

  /// Emits each time the loaded track finishes.
  Stream<void> get completed;

  /// Playback position of the loaded track.
  Stream<Duration> get position;
  Future<void> dispose();
}

class JustAudioEngine implements AudioEngine {
  JustAudioEngine({AudioPlayer? player}) : _player = player ?? AudioPlayer() {
    _sub = _player.processingStateStream.listen((s) {
      if (s == ProcessingState.completed) _completed.add(null);
    });
  }

  final AudioPlayer _player;
  final _completed = StreamController<void>.broadcast();
  late final StreamSubscription<ProcessingState> _sub;

  @override
  Future<void> load(String url) async {
    // Stop first: when the previous track has just completed, just_audio still counts
    // as "playing" and setUrl can leave the old track loaded (on web it replays it),
    // so recitation never moves past the first ayah and word taps repeat one word.
    await _player.stop();
    await _player.setUrl(url);
  }

  // just_audio's play() future completes when playback stops, so don't await it.
  @override
  Future<void> play() async => unawaited(_player.play());

  @override
  Future<void> pause() => _player.pause();

  @override
  Future<void> stop() => _player.stop();

  @override
  Future<void> setSpeed(double speed) => _player.setSpeed(speed);

  @override
  Stream<void> get completed => _completed.stream;

  @override
  Stream<Duration> get position => _player.positionStream;

  @override
  Future<void> dispose() async {
    await _sub.cancel();
    await _completed.close();
    await _player.dispose();
  }
}
