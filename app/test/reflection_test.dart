import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/today/data/reflection_repository.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

class _Content extends FakeContentRepository {
  @override
  Future<List<Chapter>> chapters({String language = 'en'}) async => const [
    Chapter(
      id: 94,
      nameSimple: 'Ash-Sharh',
      nameArabic: 'الشرح',
      translatedName: 'The Relief',
      versesCount: 8,
      revelationPlace: 'makkah',
      firstPage: 596,
      bismillahPre: true,
    ),
  ];
}

void main() {
  Future<ReflectionView> view(FakeReflectionRepository repo) async {
    final c = ProviderContainer(
      overrides: await testOverrides(content: _Content(), reflection: repo),
    );
    addTearDown(c.dispose);
    c.listen(reflectionProvider, (_, _) {});
    return await c.read(reflectionProvider.future);
  }

  test('combines a range into one Arabic string with a reference', () async {
    final v = await view(FakeReflectionRepository());
    expect(v.arabic, '$sampleAyahText $sampleAyahText');
    expect(v.translation, 'In the Name of Allah In the Name of Allah');
    expect(v.translator, 'Saheeh');
    expect(v.reference, 'Ash-Sharh 94:5–6');
  });

  test('a single ayah has no range in the reference', () async {
    final v = await view(FakeReflectionRepository(to: '94:5'));
    expect(v.reference, 'Ash-Sharh 94:5');
    expect(v.arabic, sampleAyahText);
  });
}
