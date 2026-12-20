// Quran Lock self-lock: the block screen's buttons. A shield can't open
// another app, so "Open Jariya" posts a local notification whose tap opens
// Today; the early unlock follows LockRules (two taps 30 s apart, 3 a day).
import Foundation
import ManagedSettings
import UserNotifications

class ShieldActionExtension: ShieldActionDelegate {
  override func handle(action: ShieldAction, for application: ApplicationToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
    handle(action, completionHandler)
  }

  override func handle(action: ShieldAction, for webDomain: WebDomainToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
    handle(action, completionHandler)
  }

  override func handle(action: ShieldAction, for category: ActivityCategoryToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
    handle(action, completionHandler)
  }

  private func handle(_ action: ShieldAction, _ done: @escaping (ShieldActionResponse) -> Void) {
    let store = LockStore()
    switch action {
    case .primaryButtonPressed:
      postOpenJariya(store) { done(.close) }
    case .secondaryButtonPressed:
      // A Child Device has no Early unlock; the button is not drawn, and a stray press changes nothing.
      if store.state.mode == "child" { return done(.close) }
      let now = LockNow.current()
      let out = LockRules.tapEarlyUnlock(store.state, now)
      store.state = out.state
      if out.result == .unlocked, let until = out.state.earlyUntilMs {
        store.scheduleEarlyEnd(untilMs: until)
        store.applyShield(now)
        done(.close)
      } else {
        // Redraws the shield with the new early-unlock line.
        done(.defer)
      }
    @unknown default:
      done(.close)
    }
  }

  private func postOpenJariya(_ store: LockStore, then finish: @escaping () -> Void) {
    let copy = store.copy
    let content = UNMutableNotificationContent()
    content.title = copy["notifyTitle"] ?? "Jariya"
    content.body = copy["notifyBody"] ?? "Tap to read today's Daily Portion."
    content.sound = nil
    // expo-notifications reads a notification's data from userInfo["body"].
    content.userInfo = ["body": ["jariyaQuranLock": true, "route": "/today"]]
    let request = UNNotificationRequest(
      identifier: "jariya.quranSelfLock.open", content: content, trigger: nil)
    UNUserNotificationCenter.current().add(request) { _ in finish() }
  }
}
