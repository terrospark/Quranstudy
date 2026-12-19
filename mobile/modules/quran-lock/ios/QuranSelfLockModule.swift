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
  @Field var copy: [String: String] = [:]
  @Field var colors: [String: String] = [:]
  @Field var notificationsAllowed: Bool = false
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

    AsyncFunction("requestAuthorization") { (promise: Promise) in
      Task { @MainActor in
        do {
          try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
        } catch {
          // Refused or not available: the status below says which.
        }
        promise.resolve(Self.status(AuthorizationCenter.shared.authorizationStatus))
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
      if !options.enabled {
        state.waitStartedMs = nil
        state.earlyUntilMs = nil
      }
      self.store.state = state
      self.store.copy = options.copy
      self.store.colors = options.colors
      self.store.notificationsAllowed = options.notificationsAllowed
      if options.enabled {
        try self.store.scheduleDaily()
      } else {
        self.store.stopSchedules()
      }
      self.store.applyShield()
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

    AsyncFunction("state") { () -> [String: Any] in
      let now = LockNow.current()
      let state = self.store.state
      let selection = self.store.selection
      // The extensions may have changed things since the last call; re-apply.
      self.store.applyShield(now)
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
        "authorization": Self.status(AuthorizationCenter.shared.authorizationStatus),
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
