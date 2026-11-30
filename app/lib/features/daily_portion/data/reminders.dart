import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_timezone/flutter_timezone.dart';
import 'package:timezone/data/latest_all.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

/// Gentle, guilt-free reminder messages. Rotated by day.
const reminderMessages = [
  'A few minutes with the Quran today? Your daily portion is waiting.',
  'Whenever you are ready, your daily portion is here.',
  'Even a little, done consistently, is beloved. Time for your dailyPortion?',
  'Take a calm moment for the Quran today.',
];

String reminderMessageFor(DateTime day) =>
    reminderMessages[day.difference(DateTime(2026)).inDays.abs() % reminderMessages.length];

/// Reminders are scheduled on the device. No push service is used.
abstract class ReminderScheduler {
  /// Schedules a daily reminder at [hhmm] ('HH:MM' local time) for [learnerKey].
  Future<void> scheduleDaily({
    required String learnerKey,
    required String hhmm,
    required String name,
  });
  Future<void> cancel(String learnerKey);
}

class LocalReminderScheduler implements ReminderScheduler {
  final _plugin = FlutterLocalNotificationsPlugin();
  bool _ready = false;

  Future<void> _init() async {
    if (_ready) return;
    tzdata.initializeTimeZones();
    try {
      final local = await FlutterTimezone.getLocalTimezone();
      tz.setLocalLocation(tz.getLocation(local.identifier));
    } on Object {
      tz.setLocalLocation(tz.getLocation('Africa/Lagos'));
    }
    await _plugin.initialize(
      settings: const InitializationSettings(
        android: AndroidInitializationSettings('@mipmap/ic_launcher'),
        iOS: DarwinInitializationSettings(
          requestAlertPermission: false,
          requestBadgePermission: false,
          requestSoundPermission: false,
        ),
      ),
    );
    _ready = true;
  }

  /// Stable notification id per learner.
  int _id(String learnerKey) => learnerKey.hashCode & 0x7fffffff;

  @override
  Future<void> scheduleDaily({
    required String learnerKey,
    required String hhmm,
    required String name,
  }) async {
    await _init();
    await _plugin
        .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
        ?.requestNotificationsPermission();
    await _plugin
        .resolvePlatformSpecificImplementation<IOSFlutterLocalNotificationsPlugin>()
        ?.requestPermissions(alert: true, sound: true);

    final parts = hhmm.split(':').map(int.parse).toList();
    final now = tz.TZDateTime.now(tz.local);
    var at = tz.TZDateTime(tz.local, now.year, now.month, now.day, parts[0], parts[1]);
    if (!at.isAfter(now)) at = at.add(const Duration(days: 1));

    await _plugin.zonedSchedule(
      id: _id(learnerKey),
      scheduledDate: at,
      title: 'Daily portion · $name',
      body: reminderMessageFor(at),
      notificationDetails: const NotificationDetails(
        android: AndroidNotificationDetails(
          'daily_portion_reminders',
          'Daily portion reminders',
          channelDescription: 'A gentle daily reminder for your Quran portion',
        ),
        iOS: DarwinNotificationDetails(),
      ),
      androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
      matchDateTimeComponents: DateTimeComponents.time,
    );
  }

  @override
  Future<void> cancel(String learnerKey) async {
    await _init();
    await _plugin.cancel(id: _id(learnerKey));
  }
}

final reminderSchedulerProvider = Provider<ReminderScheduler>((_) => LocalReminderScheduler());

/// The device's IANA time zone (used for daily portion day boundaries on the server).
final deviceTimezoneProvider = Provider<Future<String> Function()>(
  (_) => () async {
    try {
      return (await FlutterTimezone.getLocalTimezone()).identifier;
    } on Object {
      return 'Africa/Lagos';
    }
  },
);
