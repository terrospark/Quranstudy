enum DailyPortionUnit {
  ayahs('ayahs', 'ayahs'),
  pages('pages', 'pages'),
  minutes('minutes', 'minutes');

  DailyPortionUnit(this.wire, this.label);
  final String wire;
  final String label;

  static DailyPortionUnit fromWire(String? v) =>
      values.firstWhere((e) => e.wire == v, orElse: () => DailyPortionUnit.ayahs);
}

class DailyPortionSettings {
  const DailyPortionSettings({
    required this.unit,
    required this.amount,
    this.reminderTime,
    this.timezone = 'Africa/Lagos',
  });

  factory DailyPortionSettings.fromJson(Map<String, dynamic> j) => DailyPortionSettings(
    unit: DailyPortionUnit.fromWire(j['unit'] as String?),
    amount: (j['amount'] as num?)?.toInt() ?? 1,
    reminderTime: j['reminder_time'] as String?,
    timezone: j['timezone'] as String? ?? 'Africa/Lagos',
  );

  final DailyPortionUnit unit;
  final int amount;

  /// 'HH:MM' local time, or null for no reminder.
  final String? reminderTime;
  final String timezone;

  Map<String, Object?> toJson() => {
    'unit': unit.wire,
    'amount': amount,
    'reminder_time': reminderTime,
    'timezone': timezone,
  };
}

class StreakInfo {
  const StreakInfo({
    required this.current,
    required this.longest,
    required this.graceAvailable,
    this.graceUsedOn,
  });

  factory StreakInfo.fromJson(Map<String, dynamic>? j) => StreakInfo(
    current: (j?['current'] as num?)?.toInt() ?? 0,
    longest: (j?['longest'] as num?)?.toInt() ?? 0,
    graceAvailable: j?['graceAvailable'] != false,
    graceUsedOn: j?['graceUsedOn'] as String?,
  );

  final int current;
  final int longest;
  final bool graceAvailable;
  final String? graceUsedOn;
}

class DailyPortionToday {
  const DailyPortionToday({required this.date, required this.amountDone, required this.completed});
  factory DailyPortionToday.fromJson(Map<String, dynamic>? j) => DailyPortionToday(
    date: j?['date'] as String? ?? '',
    amountDone: (j?['amount_done'] as num?)?.toInt() ?? 0,
    completed: j?['completed'] == true,
  );
  final String date;
  final int amountDone;
  final bool completed;
}

/// Today's slice of the Quran for the daily portion, as chosen by the server.
class DailyPortionSlice {
  const DailyPortionSlice({
    required this.from,
    required this.to,
    required this.keys,
    required this.total,
    required this.done,
    required this.remaining,
  });

  factory DailyPortionSlice.fromJson(Map<String, dynamic> j) => DailyPortionSlice(
    from: j['from'] as String? ?? '',
    to: j['to'] as String? ?? '',
    keys: _strings(j['keys']),
    total: (j['total'] as num?)?.toInt() ?? 0,
    done: _strings(j['done']),
    remaining: (j['remaining'] as num?)?.toInt() ?? 0,
  );

  static List<String> _strings(Object? v) => [
    for (final e in (v as List? ?? const [])) e.toString(),
  ];

  final String from;
  final String to;
  final List<String> keys;
  final int total;
  final List<String> done;
  final int remaining;

  bool contains(String key) => keys.contains(key);
  bool isDone(String key) => done.contains(key);

  DailyPortionSlice copyWith({List<String>? done, int? remaining}) => DailyPortionSlice(
    from: from,
    to: to,
    keys: keys,
    total: total,
    done: done ?? this.done,
    remaining: remaining ?? this.remaining,
  );
}

class DailyPortionState {
  const DailyPortionState({
    required this.settings,
    required this.today,
    required this.streak,
    this.portion,
    this.portionError,
  });
  final DailyPortionSettings? settings;
  final DailyPortionToday today;
  final StreakInfo streak;

  /// Null when no daily portion is set or the portion could not be worked out.
  final DailyPortionSlice? portion;

  /// `content_unavailable` when Quran Foundation could not be reached.
  final String? portionError;

  DailyPortionState copyWith({DailyPortionSlice? portion}) => DailyPortionState(
    settings: settings,
    today: today,
    streak: streak,
    portion: portion ?? this.portion,
    portionError: portionError,
  );

  double get progress {
    final s = settings;
    if (s == null || s.amount == 0) return 0;
    return (today.amountDone / s.amount).clamp(0, 1).toDouble();
  }
}
