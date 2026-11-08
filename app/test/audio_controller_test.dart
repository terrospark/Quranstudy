import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/reader/data/content_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'helpers/fakes.dart';

void main() {
  late FakeAudioEngine engine;
  late ProviderContainer container;

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    engine = FakeAudioEngine();
    container = ProviderContainer(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        ayahAudioEngineProvider.overrideWithValue(engine),
        contentRepositoryProvider.overrideWithValue(FakeContentRepository()),
      ],
    );
  });

  tearDown(() => container.dispose());

  AudioController ctrl() => container.read(audioControllerProvider.notifier);
  AudioState state() => container.read(audioControllerProvider);

  test('plays a chapter with the chosen reciter and advances', () async {
    await ctrl().playChapter(1);
    expect(state().status, AudioStatus.playing);
    expect(state().currentVerseKey, '1:1');
    expect(engine.loaded.single, 'https://audio.test/7/1/1.mp3');
    await engine.finishTrack();
    expect(state().currentVerseKey, '1:2');
  });

  test('repeats one ayah N times then stops', () async {
    await ctrl().playChapter(1, fromVerseKey: '1:3', toVerseKey: '1:3', repeatEach: 3);
    await engine.finishTrack();
    await engine.finishTrack();
    expect(engine.loaded, List.filled(3, 'https://audio.test/7/1/3.mp3'));
    await engine.finishTrack();
    expect(state().status, AudioStatus.idle);
    expect(state().plan, isNull);
  });

  test('loops a range', () async {
    await ctrl().playChapter(1, fromVerseKey: '1:2', toVerseKey: '1:3', loopRange: true);
    for (var i = 0; i < 3; i++) {
      await engine.finishTrack();
    }
    expect(state().currentVerseKey, '1:3');
    expect(engine.loaded.map((u) => u.split('/').last), ['2.mp3', '3.mp3', '2.mp3', '3.mp3']);
  });

  test('slow playback is clamped and remembered', () async {
    await ctrl().setSpeed(0.3);
    expect(engine.speed, 0.5);
    expect(state().speed, 0.5);
    final prefs = container.read(sharedPreferencesProvider);
    expect(prefs.getDouble('reader.playbackRate'), 0.5);
  });

  test('pause and resume', () async {
    await ctrl().playChapter(1);
    await ctrl().pause();
    expect(state().status, AudioStatus.paused);
    expect(engine.playing, isFalse);
    await ctrl().resume();
    expect(state().status, AudioStatus.playing);
  });

  group('follow-along word', () {
    const ms100 = Duration(milliseconds: 100);
    const ms700 = Duration(milliseconds: 700);

    test('tracks the word being recited', () async {
      await ctrl().playChapter(1);
      await engine.emitPosition(ms100);
      expect(state().currentWord, 1);
      await engine.emitPosition(ms700);
      expect(state().currentWord, 2);
    });

    test('resets the word when the ayah changes', () async {
      await ctrl().playChapter(1);
      await engine.emitPosition(ms700);
      expect(state().currentWord, 2);
      await engine.finishTrack();
      expect(state().currentVerseKey, '1:2');
      expect(state().currentWord, isNull);
    });

    test('resets the word when a repeated ayah restarts', () async {
      await ctrl().playChapter(1, fromVerseKey: '1:1', toVerseKey: '1:1', repeatEach: 2);
      await engine.emitPosition(ms700);
      await engine.finishTrack();
      expect(state().currentWord, isNull);
    });

    test('keeps the word while paused', () async {
      await ctrl().playChapter(1);
      await engine.emitPosition(ms700);
      await ctrl().pause();
      expect(state().currentWord, 2);
    });

    test('clears the word on stop', () async {
      await ctrl().playChapter(1);
      await engine.emitPosition(ms100);
      await ctrl().stop();
      expect(state().currentWord, isNull);
    });

    test('no timings means no word', () async {
      final noTimings = ProviderContainer(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(container.read(sharedPreferencesProvider)),
          ayahAudioEngineProvider.overrideWithValue(engine),
          contentRepositoryProvider.overrideWithValue(
            FakeContentRepository()..withSegments = false,
          ),
        ],
      );
      addTearDown(noTimings.dispose);
      await noTimings.read(audioControllerProvider.notifier).playChapter(1);
      await engine.emitPosition(ms100);
      expect(noTimings.read(audioControllerProvider).currentWord, isNull);
    });
  });
}
