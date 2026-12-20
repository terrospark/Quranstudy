// Quran Lock self-lock: wakes at the Lock Start Time, at 23:59, and when an
// early unlock ends, and puts the shield up or down to match the rules.
import DeviceActivity
import Foundation

class DeviceActivityMonitorExtension: DeviceActivityMonitor {
  override func intervalDidStart(for activity: DeviceActivityName) {
    super.intervalDidStart(for: activity)
    let store = LockStore()
    store.applyShield()
    // Child mode: a new day's window starts, so the next wake (an Override end, or the 24 hours
    // without a sync) is armed again. Not on the wake window itself: starting it fires this again.
    if activity == .jariyaDaily { store.scheduleWake() }
  }

  override func intervalDidEnd(for activity: DeviceActivityName) {
    super.intervalDidEnd(for: activity)
    let store = LockStore()
    if activity == .jariyaDaily {
      // The day's window is over; tomorrow's starts at the Lock Start Time.
      store.clearShield()
    } else {
      store.applyShield()
    }
    // Child mode: whichever interval just ended, arm the next wake (no-op for the Self-lock).
    store.scheduleWake()
  }
}
