// Expo module "QuranSelfLock": Quran Lock for a Learner's own iPhone, using
// Apple Screen Time (FamilyControls .individual). The app talks to it through
// src/native/quranSelfLock.ts. The extensions in mobile/targets/* read the same
// App Group state through LockStore.
import ExpoModulesCore
import FamilyControls
import SwiftUI
import UIKit

struct ConfigureOptions: Record {
  @Field var enabled: Bool = false
  @Field var startMinutes: Int = 540
  // Absent copy, colours or notification flag keep what is stored (the background task has none).
  @Field var copy: [String: String]?
  @Field var colors: [String: String]?
  @Field var notificationsAllowed: Bool?
  // Child mode (the Parent's rules, copied from the server). Absent mode = the Self-lock.
  @Field var mode: String?
  @Field var openUntilMs: Double?
  @Field var lastSyncMs: Double?
  @Field var doneToday: Bool?
}

struct PickerOptions: Record {
  @Field var title: String = ""
  @Field var done: String = "Done"
  @Field var cancel: String = "Cancel"
}

public final class QuranSelfLockModule: Module {
  private let store = LockStore()

  public func definition() -> ModuleDefinition {
    Name("QuranSelfLock")

    Function("isSupported") { () -> Bool in true }

    AsyncFunction("authorizationStatus") { () -> String in
      Self.status(AuthorizationCenter.shared.authorizationStatus)
    }

    // member: "individual" (Self-lock, Soft lock) or "child" (Firm lock). Resolves the status, or
    // "cancelled", "not_child" (Apple account is not a child account) or "conflict".
    AsyncFunction("requestAuthorization") { (member: String, promise: Promise) in
      Task { @MainActor in
        let target: FamilyControlsMember = member == "child" ? .child : .individual
        do {
          try await AuthorizationCenter.shared.requestAuthorization(for: target)
          self.store.authMember = member == "child" ? "child" : "individual"
        } catch {
          return promise.resolve(Self.failure(error))
        }
        promise.resolve(Self.status(AuthorizationCenter.shared.authorizationStatus))
      }
    }

    // Hands the Screen Time permission back (letting go of a child lock). Resolves false on failure.
    AsyncFunction("giveBackAuthorization") { (promise: Promise) in
      AuthorizationCenter.shared.revokeAuthorization { result in
        switch result {
        case .success:
          self.store.authMember = nil
          promise.resolve(true)
        case .failure:
          promise.resolve(false)
        }
      }
    }

    // Apps, categories and websites to block. Resolves null when cancelled.
    AsyncFunction("pickApps") { (options: PickerOptions, promise: Promise) in
      let current = self.store.selection ?? FamilyActivitySelection()
      self.present(options: options, selection: current) { picked in
        guard let picked else { return promise.resolve(nil) }
        self.store.selection = picked
        self.store.applyShield()
        promise.resolve(Self.counts(picked))
      }
    }.runOnQueue(.main)

    // Jariya itself, so a blocked category never blocks it. Resolves true only
    // when exactly one app and nothing else was chosen.
    AsyncFunction("pickJariya") { (options: PickerOptions, promise: Promise) in
      self.present(options: options, selection: FamilyActivitySelection()) { picked in
        guard let picked, picked.applicationTokens.count == 1, picked.categoryTokens.isEmpty,
              picked.webDomainTokens.isEmpty, let token = picked.applicationTokens.first else {
          return promise.resolve(false)
        }
        self.store.jariyaToken = token
        self.store.applyShield()
        promise.resolve(true)
      }
    }.runOnQueue(.main)

    AsyncFunction("configure") { (options: ConfigureOptions) in
      var state = self.store.state
      state.enabled = options.enabled
      state.startMinutes = options.startMinutes
      if options.mode == "child" {
        state.mode = "child"
        state.openUntilMs = options.openUntilMs
        state.lastSyncMs = options.lastSyncMs
        state.waitStartedMs = nil
        state.earlyUntilMs = nil
        // Never clears an existing mark for today.
        if options.doneToday == true { state.doneDate = LockNow.current().dateKey }
      } else {
        state.mode = "self"
        state.openUntilMs = nil
        state.lastSyncMs = nil
      }
      if !options.enabled {
        state.waitStartedMs = nil
        state.earlyUntilMs = nil
      }
      self.store.state = state
      if let copy = options.copy { self.store.copy = copy }
      if let colors = options.colors { self.store.colors = colors }
      if let allowed = options.notificationsAllowed { self.store.notificationsAllowed = allowed }
      if options.enabled {
        try self.store.scheduleDaily()
      } else {
        self.store.stopSchedules()
      }
      self.store.applyShield()
      // Child mode: wake when the Parent Override or the 24 hours without a sync run out.
      self.store.scheduleWake()
    }

    // Turns the lock off but keeps the picked apps, start time and copy (Daily Portion removed).
    AsyncFunction("disable") {
      var state = self.store.state
      state.enabled = false
      state.waitStartedMs = nil
      state.earlyUntilMs = nil
      self.store.state = state
      self.store.stopSchedules()
      self.store.applyShield()
    }

    // The Daily Portion was finished today: open the apps until tomorrow's Lock Start Time.
    AsyncFunction("markDoneToday") { (dateKey: String) in
      var state = self.store.state
      state.doneDate = dateKey
      self.store.state = state
      self.store.applyShield()
    }

    // The server refused the tap that marked the day done: take the mark back, but only the mark for
    // exactly this day (a mark from another day, or from a later sync, stays), then lock again if due.
    AsyncFunction("clearDoneToday") { (dateKey: String) in
      var state = self.store.state
      guard state.doneDate == dateKey else { return }
      state.doneDate = nil
      self.store.state = state
      self.store.applyShield()
    }

    // Re-applies the saved rules without changing them: the shield, and in child mode the next wake.
    // The app calls it when a sync could not reach the server.
    AsyncFunction("reapply") {
      let now = LockNow.current()
      self.store.applyShield(now)
      self.store.scheduleWake(now)
    }

    AsyncFunction("state") { () -> [String: Any] in
      let now = LockNow.current()
      let state = self.store.state
      let selection = self.store.selection
      // The extensions may have changed things since the last call; re-apply.
      self.store.applyShield(now)
      let authorization = Self.status(AuthorizationCenter.shared.authorizationStatus)
      var openUntil: Any = NSNull()
      if let value = state.openUntilMs { openUntil = value }
      var lastSync: Any = NSNull()
      if let value = state.lastSyncMs { lastSync = value }
      var scheduleError: Any = NSNull()
      if let value = self.store.scheduleError { scheduleError = value }
      var member: Any = NSNull()
      if authorization == "approved", let value = self.store.authMember { member = value }
      return [
        "enabled": state.enabled,
        "startMinutes": state.startMinutes,
        "lockedNow": self.store.lockedNow(now),
        "doneToday": state.doneDate == now.dateKey,
        "unlocksLeft": LockRules.unlocksLeft(state, now),
        "apps": selection?.applicationTokens.count ?? 0,
        "categories": selection?.categoryTokens.count ?? 0,
        "websites": selection?.webDomainTokens.count ?? 0,
        "hasJariya": self.store.jariyaToken != nil,
        "authorization": authorization,
        "mode": state.mode,
        "openUntilMs": openUntil,
        "lastSyncMs": lastSync,
        "authorizationMember": member,
        "scheduleError": scheduleError,
      ]
    }

    AsyncFunction("clearAll") {
      self.store.clearAll()
    }
  }

  // MARK: - Helpers

  private static func status(_ s: AuthorizationStatus) -> String {
    switch s {
    case .approved: return "approved"
    case .denied: return "denied"
    case .notDetermined: return "notDetermined"
    @unknown default: return "notDetermined"
    }
  }

  /// Maps a failed permission request to the words the app understands.
  private static func failure(_ error: Error) -> String {
    if let e = error as? FamilyControlsError {
      switch e {
      case .invalidAccountType: return "not_child"
      case .authorizationConflict: return "conflict"
      default: break
      }
    }
    // The cancel case is matched by name so a spelling difference in the SDK cannot break the build.
    if String(describing: error).lowercased().contains("cancel") { return "cancelled" }
    return "denied"
  }

  private static func counts(_ s: FamilyActivitySelection) -> [String: Int] {
    [
      "apps": s.applicationTokens.count,
      "categories": s.categoryTokens.count,
      "websites": s.webDomainTokens.count,
    ]
  }

  private func present(
    options: PickerOptions,
    selection: FamilyActivitySelection,
    done: @escaping (FamilyActivitySelection?) -> Void
  ) {
    guard let presenter = appContext?.utilities?.currentViewController() else {
      return done(nil)
    }
    var finished = false
    var host: UIViewController?
    let finish: (FamilyActivitySelection?) -> Void = { picked in
      guard !finished else { return }
      finished = true
      host?.dismiss(animated: true)
      done(picked)
    }
    let sheet = PickerSheet(
      selection: selection, title: options.title, doneLabel: options.done,
      cancelLabel: options.cancel, onFinish: finish)
    let controller = UIHostingController(rootView: sheet)
    // Swiping the sheet away would leave the promise waiting; use the buttons.
    controller.isModalInPresentation = true
    host = controller
    presenter.present(controller, animated: true)
  }
}

struct PickerSheet: View {
  @State var selection: FamilyActivitySelection
  let title: String
  let doneLabel: String
  let cancelLabel: String
  let onFinish: (FamilyActivitySelection?) -> Void

  var body: some View {
    NavigationView {
      FamilyActivityPicker(selection: $selection)
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .cancellationAction) {
            Button(cancelLabel) { onFinish(nil) }
          }
          ToolbarItem(placement: .confirmationAction) {
            Button(doneLabel) { onFinish(selection) }
          }
        }
    }
    .navigationViewStyle(.stack)
  }
}
