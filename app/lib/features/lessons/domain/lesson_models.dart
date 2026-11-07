class LessonItem {
  const LessonItem({
    required this.id,
    required this.glyph,
    required this.name,
    required this.transliteration,
    this.audio,
  });
  factory LessonItem.fromJson(Map<String, dynamic> j) => LessonItem(
    id: j['id'] as String,
    glyph: j['glyph'] as String,
    name: j['name'] as String,
    transliteration: j['transliteration'] as String? ?? '',
    audio: j['audio'] as String?,
  );
  final String id;
  final String glyph;
  final String name;
  final String transliteration;

  /// Audio slot: null until a recording is added to the catalog.
  final String? audio;
}

class Lesson {
  const Lesson({
    required this.id,
    required this.title,
    required this.description,
    required this.items,
  });
  factory Lesson.fromJson(Map<String, dynamic> j) => Lesson(
    id: j['id'] as String,
    title: j['title'] as String,
    description: j['description'] as String? ?? '',
    items: (j['items'] as List).whereType<Map<String, dynamic>>().map(LessonItem.fromJson).toList(),
  );
  final String id;
  final String title;
  final String description;
  final List<LessonItem> items;
}

class LessonUnit {
  const LessonUnit({
    required this.id,
    required this.title,
    required this.description,
    required this.lessons,
  });
  factory LessonUnit.fromJson(Map<String, dynamic> j) => LessonUnit(
    id: j['id'] as String,
    title: j['title'] as String,
    description: j['description'] as String? ?? '',
    lessons: (j['lessons'] as List).whereType<Map<String, dynamic>>().map(Lesson.fromJson).toList(),
  );
  final String id;
  final String title;
  final String description;
  final List<Lesson> lessons;
}

class LessonCatalog {
  const LessonCatalog({required this.units, this.placeholder = false});
  factory LessonCatalog.fromJson(Map<String, dynamic> j) => LessonCatalog(
    units: (j['units'] as List? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(LessonUnit.fromJson)
        .toList(),
    placeholder: j['placeholder'] == true,
  );
  final List<LessonUnit> units;
  final bool placeholder;

  Lesson? lesson(String id) {
    for (final u in units) {
      for (final l in u.lessons) {
        if (l.id == id) return l;
      }
    }
    return null;
  }
}

class LessonProgress {
  const LessonProgress({required this.stars, required this.badges});
  final Map<String, int> stars;
  final List<String> badges;

  int get totalStars => stars.values.fold(0, (a, b) => a + b);
}

/// Friendly names for badge keys awarded by the server.
String badgeLabel(String key) => switch (key) {
  'first_lesson' => 'First lesson',
  'unit_letters' => 'All the letters',
  'unit_sounds' => 'Vowel sounds',
  'unit_joining' => 'Joining letters',
  'first_memorized' => 'First ayah memorized',
  final k when k.startsWith('streak_') => '${k.substring(7)}-day streak',
  final k => k.replaceAll('_', ' '),
};
