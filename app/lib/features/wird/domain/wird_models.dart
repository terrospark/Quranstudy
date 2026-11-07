enum WirdUnit {
  ayahs('ayahs', 'ayahs'),
  pages('pages', 'pages'),
  minutes('minutes', 'minutes');

  WirdUnit(this.wire, this.label);
  final String wire;
  final String label;

  static WirdUnit fromWire(String? v) =>
      values.firstWhere((e) => e.wire == v, orElse: () => WirdUnit.ayahs);
}

class WirdSettings {
  const WirdSettings({
    required this.unit,
    required this.amount,
    this.reminderTime,
    this.timezone = 'Africa/Lagos',
  });

  factory WirdSettings.fromJson(Map<String, dynamic> j) => WirdSettings(
    unit: WirdUnit.fromWire(j['unit'] as String?),
    amount: (j['amount'] as num?)?.toInt() ?? 1,
    reminderTime: j['reminder_time'] as String?,
    timezone: j['timezone'] as String? ?? 'Africa/Lagos',
  );

  final WirdUnit unit;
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

class WirdToday {
  const WirdToday({required this.date, required this.amountDone, required this.completed});
  factory WirdToday.fromJson(Map<String, dynamic>? j) => WirdToday(
    date: j?['date'] as String? ?? '',
    amountDone: (j?['amount_done'] as num?)?.toInt() ?? 0,
    completed: j?['completed'] == true,
  );
  final String date;
  final int amountDone;
  final bool completed;
}

class WirdState {
  const WirdState({required this.settings, required this.today, required this.streak});
  final WirdSettings? settings;
  final WirdToday today;
  final StreakInfo streak;

  double get progress {
    final s = settings;
    if (s == null || s.amount == 0) return 0;
    return (today.amountDone / s.amount).clamp(0, 1).toDouble();
  }
}
