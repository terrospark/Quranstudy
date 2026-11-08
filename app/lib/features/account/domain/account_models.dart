enum AgeBand {
  under13('under_13', 'Under 13'),
  teen('13_17', '13–17'),
  adult('18_plus', '18 or older');

  AgeBand(this.wire, this.label);
  final String wire;
  final String label;

  static AgeBand fromWire(String? v) =>
      values.firstWhere((e) => e.wire == v, orElse: () => AgeBand.adult);

  bool get isMinor => this != AgeBand.adult;
}

enum ReadingLevel {
  cannotRead('cannot_read', "I can't read Arabic yet"),
  learningLetters('learning_letters', "I'm learning the letters"),
  readsSlowly('reads_slowly', 'I can read slowly'),
  readsFluently('reads_fluently', 'I read fluently'),
  memorizing('memorizing', "I'm memorizing");

  ReadingLevel(this.wire, this.label);
  final String wire;
  final String label;

  static ReadingLevel fromWire(String? v) =>
      values.firstWhere((e) => e.wire == v, orElse: () => ReadingLevel.cannotRead);
}

enum LearningGoal {
  learnToRead('learn_to_read', 'Learn to read the Quran'),
  understand('understand', 'Understand what I read'),
  memorize('memorize', 'Memorize (hifz)'),
  dailyReading('daily_reading', 'Build a daily reading habit');

  LearningGoal(this.wire, this.label);
  final String wire;
  final String label;

  static LearningGoal fromWire(String? v) =>
      values.firstWhere((e) => e.wire == v, orElse: () => LearningGoal.dailyReading);
}

enum ConsentStatus {
  none,
  pending,
  confirmed,
  revoked;

  static ConsentStatus fromWire(String? v) =>
      values.firstWhere((e) => e.name == v, orElse: () => ConsentStatus.none);
}

class Account {
  const Account({required this.id, required this.role, this.displayName});
  factory Account.fromJson(Map<String, dynamic> j) => Account(
    id: j['id'] as String,
    role: j['role'] as String,
    displayName: j['display_name'] as String?,
  );
  final String id;

  /// 'learner' or 'parent'.
  final String role;
  final String? displayName;
}

class Learner {
  const Learner({
    required this.id,
    required this.kind,
    required this.nickname,
    required this.ageBand,
    required this.level,
    required this.goal,
    required this.childMode,
    this.avatarKey,
  });

  factory Learner.fromJson(Map<String, dynamic> j) => Learner(
    id: j['id'] as String,
    kind: j['kind'] as String,
    nickname: j['nickname'] as String,
    ageBand: AgeBand.fromWire(j['age_band'] as String?),
    level: ReadingLevel.fromWire(j['level'] as String?),
    goal: LearningGoal.fromWire(j['goal'] as String?),
    childMode: j['child_mode'] == true,
    avatarKey: j['avatar_key'] as String?,
  );

  final String id;

  /// 'self' or 'child'.
  final String kind;
  final String nickname;
  final AgeBand ageBand;
  final ReadingLevel level;
  final LearningGoal goal;
  final bool childMode;
  final String? avatarKey;

  bool get isChild => kind == 'child';
}

class MeState {
  const MeState({required this.account, required this.learners, required this.consent, this.email});

  factory MeState.fromJson(Map<String, dynamic> j) => MeState(
    account: j['account'] == null ? null : Account.fromJson(j['account'] as Map<String, dynamic>),
    learners: (j['learners'] as List? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(Learner.fromJson)
        .toList(),
    consent: ConsentStatus.fromWire((j['consent'] as Map?)?['status'] as String?),
    email: j['email'] as String?,
  );

  final Account? account;
  final List<Learner> learners;
  final ConsentStatus consent;
  final String? email;
}
