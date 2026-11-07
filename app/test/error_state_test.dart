import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/reader/domain/models.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

/// Content repository whose chapter list always fails with the given error.
class FailingContent extends FakeContentRepository {
  FailingContent(this.error);
  final Exception error;
  int calls = 0;

  @override
  Future<List<Chapter>> chapters({String language = 'en'}) async {
    calls++;
    throw error;
  }
}

void main() {
  group('retry policy', () {
    test('never retries HTTP errors', () {
      expect(jariyaRetry(0, ApiException(503, 'content_not_configured', 'x')), isNull);
      expect(jariyaRetry(0, ApiException(404, 'not_found', 'x')), isNull);
    });
    test('retries network errors twice, then stops', () {
      final e = ApiException(null, 'network_error', 'offline');
      expect(jariyaRetry(0, e), isNotNull);
      expect(jariyaRetry(1, e), isNotNull);
      expect(jariyaRetry(2, e), isNull);
    });
    test('never retries programming errors', () {
      expect(jariyaRetry(0, StateError('bug')), isNull);
    });
  });

  testWidgets('a server error shows a message and Try again, not an endless spinner', (
    tester,
  ) async {
    final content = FailingContent(
      ApiException(503, 'content_not_configured', 'Quran content is not configured'),
    );
    final overrides = await testOverrides(
      prefs: {'onboarding.status': 'skipped'},
      content: content,
    );
    await tester.pumpWidget(jariyaScope(overrides: overrides, child: const JariyaApp()));
    await tester.pump(const Duration(seconds: 5));
    await tester.pump(const Duration(seconds: 5));
    expect(find.text('Quran content is not configured'), findsOneWidget);
    expect(find.text('Try again'), findsOneWidget);
    expect(content.calls, 1);

    await tester.tap(find.text('Try again'));
    await tester.pump(const Duration(seconds: 1));
    expect(content.calls, 2);
  });
}
