// Quran Lock self-lock state on iPhone, shared by the app and its Screen Time
// extensions through the App Group. Everything stays on the phone (ADR 0026).
//
// Compiled into the QuranSelfLock module and into each Screen Time extension: mobile/targets/*
// hold exact copies of this file (a jest test fails when they differ). Edit this one, then copy.
import DeviceActivity
import FamilyControls
import Foundation
import ManagedSettings

public extension DeviceActivityName {
  /// Lock Start Time → 23:59, every day.
  static let jariyaDaily = DeviceActivityName("jariya.daily")
  /// Ends an early unlock.
  static let jariyaEarly = DeviceActivityName("jariya.early")
}

public extension ManagedSettingsStore.Name {
  static let jariyaSelf = ManagedSettingsStore.Name("jariya.self")
}

public enum LockStoreError: Error {
  case schedule(String)
}

public final class LockStore {
  public static let appGroup = "group.org.alameenfoundation.jariya"

  enum Key {
    static let state = "jariya.self.state"
    static let selection = "jariya.self.selection"
    static let jariya = "jariya.self.jariyaToken"
    static let copy = "jariya.self.copy"
    static let colors = "jariya.self.colors"
    static let notifications = "jariya.self.notificationsAllowed"
    /// Which Screen Time permission Jariya asked for and was given ("individual" or "child").
    /// Not in `all`: Apple's permission outlives a clearAll; giving it back clears this.
    static let authMember = "jariya.self.authMember"
    /// The last time Apple refused to start a schedule, so the app can show why a wake never came.
    static let scheduleError = "jariya.self.scheduleError"
    static let all = [state, selection, jariya, copy, colors, notifications, scheduleError]
  }

  let defaults: UserDefaults

  public init(defaults: UserDefaults? = nil) {
    self.defaults = defaults ?? UserDefaults(suiteName: LockStore.appGroup) ?? .standard
  }

  // MARK: - Saved values

  public var state: SelfLockState {
    get { decode(SelfLockState.self, Key.state) ?? .off }
    set { encode(newValue, Key.state) }
  }

  /// The apps, categories and websites the Learner chose to block.
  public var selection: FamilyActivitySelection? {
    get { decode(FamilyActivitySelection.self, Key.selection) }
    set { encode(newValue, Key.selection) }
  }

  /// Jariya itself, chosen by the Learner, so a blocked category never blocks it.
  public var jariyaToken: ApplicationToken? {
    get { decode(ApplicationToken.self, Key.jariya) }
    set { encode(newValue, Key.jariya) }
  }

  /// Shield and notification copy in the Learner's Interface Language, written by the app.
  public var copy: [String: String] {
    get { defaults.dictionary(forKey: Key.copy) as? [String: String] ?? [:] }
    set { defaults.set(newValue, forKey: Key.copy) }
  }

  /// Shield colours (#RRGGBB) from the app's theme.
  public var colors: [String: String] {
    get { defaults.dictionary(forKey: Key.colors) as? [String: String] ?? [:] }
    set { defaults.set(newValue, forKey: Key.colors) }
  }

  public var notificationsAllowed: Bool {
    get { defaults.bool(forKey: Key.notifications) }
    set { defaults.set(newValue, forKey: Key.notifications) }
  }

  public var authMember: String? {
    get { defaults.string(forKey: Key.authMember) }
    set {
      if let newValue {
        defaults.set(newValue, forKey: Key.authMember)
      } else {
        defaults.removeObject(forKey: Key.authMember)
      }
    }
  }

  /// The last schedule Apple refused to start (nil when the last attempt worked). Never thrown away silently.
  public var scheduleError: String? {
    get { defaults.string(forKey: Key.scheduleError) }
    set {
      if let newValue {
        defaults.set(newValue, forKey: Key.scheduleError)
      } else {
        defaults.removeObject(forKey: Key.scheduleError)
      }
    }
  }

  // MARK: - Shield

  /// What to block: the chosen apps without Jariya, and the chosen categories with Jariya as
  /// an exception. Kept apart from the store so the rule is easy to read and check.
  public static func shieldPlan(
    selection: FamilyActivitySelection, jariya: ApplicationToken?
  ) -> (apps: Set<ApplicationToken>, categories: Set<ActivityCategoryToken>, except: Set<ApplicationToken>, webDomains: Set<WebDomainToken>) {
    var apps = selection.applicationTokens
    var except = Set<ApplicationToken>()
    if let jariya {
      apps.remove(jariya)
      except.insert(jariya)
    }
    return (apps, selection.categoryTokens, except, selection.webDomainTokens)
  }

  public func lockedNow(_ now: LockNow = .current()) -> Bool {
    guard let selection, LockRules.shouldShield(state, now) else { return false }
    return !selection.applicationTokens.isEmpty || !selection.categoryTokens.isEmpty
      || !selection.webDomainTokens.isEmpty
  }

  /// Puts the shield up or takes it down to match the rules right now.
  public func applyShield(_ now: LockNow = .current()) {
    guard lockedNow(now), let selection else {
      clearShield()
      return
    }
    let plan = LockStore.shieldPlan(selection: selection, jariya: jariyaToken)
    let store = ManagedSettingsStore(named: .jariyaSelf)
    store.shield.applications = plan.apps.isEmpty ? nil : plan.apps
    store.shield.applicationCategories = plan.categories.isEmpty
      ? nil : .specific(plan.categories, except: plan.except)
    store.shield.webDomains = plan.webDomains.isEmpty ? nil : plan.webDomains
    store.shield.webDomainCategories = plan.categories.isEmpty ? nil : .specific(plan.categories)
  }

  public func clearShield() {
    ManagedSettingsStore(named: .jariyaSelf).clearAllSettings()
  }

  // MARK: - Schedules

  /// Starts (or restarts) the daily window from the Lock Start Time to 23:59.
  /// Apple needs a window of at least 15 minutes, so the latest start is 23:44.
  public func scheduleDaily() throws {
    let start = min(max(state.startMinutes, 0), 23 * 60 + 44)
    let schedule = DeviceActivitySchedule(
      intervalStart: DateComponents(hour: start / 60, minute: start % 60),
      intervalEnd: DateComponents(hour: 23, minute: 59),
      repeats: true)
    let center = DeviceActivityCenter()
    center.stopMonitoring([.jariyaDaily])
    do {
      try center.startMonitoring(.jariyaDaily, during: schedule)
      scheduleError = nil
    } catch {
      scheduleError = "daily: \(String(describing: error))"
      throw LockStoreError.schedule(String(describing: error))
    }
  }

  /// Wakes the monitor when an early unlock ends so the shield goes back up.
  /// Apple needs a window of at least 15 minutes, so it starts early enough to be 16 minutes long
  /// even when the end is close (a minute in the past at the least), and it never ends in the past.
  /// A refusal is kept in `scheduleError` for the app to show.
  public func scheduleEarlyEnd(untilMs: Double) {
    let calendar = Calendar.current
    let parts: Set<Calendar.Component> = [.year, .month, .day, .hour, .minute, .second]
    let now = Date()
    let end = Date(timeIntervalSince1970: max(untilMs / 1000, now.timeIntervalSince1970 + 60))
    let start = min(now.addingTimeInterval(-60), end.addingTimeInterval(-16 * 60))
    let schedule = DeviceActivitySchedule(
      intervalStart: calendar.dateComponents(parts, from: start),
      intervalEnd: calendar.dateComponents(parts, from: end),
      repeats: false)
    let center = DeviceActivityCenter()
    center.stopMonitoring([.jariyaEarly])
    do {
      try center.startMonitoring(.jariyaEarly, during: schedule)
    } catch {
      scheduleError = "wake: \(String(describing: error))"
    }
  }

  public func stopEarlySchedule() {
    DeviceActivityCenter().stopMonitoring([.jariyaEarly])
  }

  /// Child mode only: wakes the monitor when a Parent Override or the 24 hours without a sync run
  /// out, so the shield is re-checked without Jariya running. Uses the early-unlock schedule slot
  /// (the Self-lock's early unlock is not used in child mode); the Self-lock is left alone.
  public func scheduleWake(_ now: LockNow = .current()) {
    guard state.mode == "child" else { return }
    scheduleError = nil
    if let wake = LockRules.nextWakeMs(state, now) {
      scheduleEarlyEnd(untilMs: wake)
    } else {
      stopEarlySchedule()
    }
  }

  public func stopSchedules() {
    DeviceActivityCenter().stopMonitoring([.jariyaDaily, .jariyaEarly])
  }

  /// Forgets everything: schedules, shield and saved values (sign-out, turn-off).
  public func clearAll() {
    stopSchedules()
    clearShield()
    for key in Key.all { defaults.removeObject(forKey: key) }
  }

  // MARK: - Coding

  private func decode<T: Decodable>(_ type: T.Type, _ key: String) -> T? {
    guard let data = defaults.data(forKey: key) else { return nil }
    return try? JSONDecoder().decode(type, from: data)
  }

  private func encode<T: Encodable>(_ value: T?, _ key: String) {
    guard let value, let data = try? JSONEncoder().encode(value) else {
      defaults.removeObject(forKey: key)
      return
    }
    defaults.set(data, forKey: key)
  }
}
