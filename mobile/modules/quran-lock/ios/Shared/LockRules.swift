// Quran Lock self-lock rules (iPhone). Swift copy of
// src/features/quranLock/self/rules.ts; both must pass every case in
// lock-rules-cases.json next to this file. Change the cases first.
//
// Compiled into the QuranSelfLock module and into each Screen Time extension: mobile/targets/*
// hold exact copies of this file (a jest test fails when they differ). Edit this one, then copy.
import Foundation

public enum LockRules {
  /// How long an early unlock opens the apps.
  public static let earlyUnlockMs: Double = 15 * 60_000
  /// How long the Learner waits between the first and second tap.
  public static let earlyWaitMs: Double = 30_000
  /// A wait older than this starts over.
  public static let earlyWaitExpiresMs: Double = 10 * 60_000
  /// Early unlocks allowed per day.
  public static let earlyUnlocksPerDay = 3

  public static func shouldShield(_ s: SelfLockState, _ now: LockNow) -> Bool {
    if !s.enabled { return false }
    if now.minutes < s.startMinutes { return false }
    if s.doneDate == now.dateKey { return false }
    if let until = s.earlyUntilMs, until > now.ms { return false }
    return true
  }

  static func usedToday(_ s: SelfLockState, _ now: LockNow) -> Int {
    s.unlocksDate == now.dateKey ? s.unlocksUsed : 0
  }

  public static func unlocksLeft(_ s: SelfLockState, _ now: LockNow) -> Int {
    max(0, earlyUnlocksPerDay - usedToday(s, now))
  }

  /// True while a first tap has been made and the second is not yet allowed or still in time.
  public static func isWaiting(_ s: SelfLockState, _ now: LockNow) -> Bool {
    guard let started = s.waitStartedMs, now.ms >= started else { return false }
    return now.ms - started <= earlyWaitExpiresMs
  }

  public static func tapEarlyUnlock(_ s: SelfLockState, _ now: LockNow) -> (state: SelfLockState, result: EarlyTap) {
    var today = s
    today.unlocksUsed = usedToday(s, now)
    today.unlocksDate = now.dateKey
    if today.unlocksUsed >= earlyUnlocksPerDay {
      today.waitStartedMs = nil
      return (today, .noneLeft)
    }
    guard let started = today.waitStartedMs,
          now.ms - started <= earlyWaitExpiresMs,
          now.ms >= started else {
      today.waitStartedMs = now.ms
      return (today, .startedWait)
    }
    if now.ms - started < earlyWaitMs {
      return (today, .stillWaiting)
    }
    today.unlocksUsed += 1
    today.waitStartedMs = nil
    today.earlyUntilMs = now.ms + earlyUnlockMs
    return (today, .unlocked)
  }
}

public struct SelfLockState: Codable, Equatable {
  public var enabled: Bool
  /// Lock Start Time, minutes after local midnight.
  public var startMinutes: Int
  /// yyyy-mm-dd of the last day the Daily Portion was finished.
  public var doneDate: String?
  /// The day `unlocksUsed` belongs to.
  public var unlocksDate: String?
  public var unlocksUsed: Int
  public var waitStartedMs: Double?
  public var earlyUntilMs: Double?

  public static let off = SelfLockState(
    enabled: false, startMinutes: 540, doneDate: nil, unlocksDate: nil,
    unlocksUsed: 0, waitStartedMs: nil, earlyUntilMs: nil)

  // Write nulls explicitly so the JSON matches the TypeScript shape.
  enum CodingKeys: String, CodingKey {
    case enabled, startMinutes, doneDate, unlocksDate, unlocksUsed, waitStartedMs, earlyUntilMs
  }

  public func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: CodingKeys.self)
    try c.encode(enabled, forKey: .enabled)
    try c.encode(startMinutes, forKey: .startMinutes)
    try c.encode(doneDate, forKey: .doneDate)
    try c.encode(unlocksDate, forKey: .unlocksDate)
    try c.encode(unlocksUsed, forKey: .unlocksUsed)
    try c.encode(waitStartedMs, forKey: .waitStartedMs)
    try c.encode(earlyUntilMs, forKey: .earlyUntilMs)
  }
}

/// Phone-local now: epoch ms, yyyy-mm-dd, minutes after midnight.
public struct LockNow: Codable, Equatable {
  public var ms: Double
  public var dateKey: String
  public var minutes: Int

  public init(ms: Double, dateKey: String, minutes: Int) {
    self.ms = ms
    self.dateKey = dateKey
    self.minutes = minutes
  }

  /// Always the Gregorian day in the phone's time zone, to match the app's `localDateKey`: a phone
  /// set to the Hijri calendar must not write a different day and stay locked after reading.
  public static func current(_ date: Date = Date(), timeZone: TimeZone = .current) -> LockNow {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = timeZone
    let c = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: date)
    let key = String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    return LockNow(
      ms: (date.timeIntervalSince1970 * 1000).rounded(),
      dateKey: key,
      minutes: (c.hour ?? 0) * 60 + (c.minute ?? 0))
  }
}

public enum EarlyTap: String, Codable {
  case startedWait = "started_wait"
  case stillWaiting = "still_waiting"
  case unlocked = "unlocked"
  case noneLeft = "none_left"
}
