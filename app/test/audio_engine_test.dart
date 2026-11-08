import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/features/audio/data/audio_engine.dart';
import 'package:just_audio/just_audio.dart';
import 'package:mocktail/mocktail.dart';

class _MockPlayer extends Mock implements AudioPlayer;

void main() {
  late _MockPlayer player;

  setUp(() {
    player = _MockPlayer();
    when(() => player.processingStateStream).thenAnswer((_) => const Stream.empty());
    when(() => player.stop()).thenAnswer((_) async {});
    when(() => player.setUrl(any())).thenAnswer((_) async => null);
  });

  // just_audio 0.10 does not reliably switch tracks when setUrl is called while the
  // player is still "playing" in the completed state: on web it replays the old track.
  // Stopping first forces a clean load, so the next ayah (or word) really plays.
  test('load stops the player before setting the new URL', () async {
    final engine = JustAudioEngine(player: player);

    await engine.load('https://example.org/002.mp3');

    verifyInOrder([
      () => player.stop(),
      () => player.setUrl('https://example.org/002.mp3'),
    ]);
  });
}
