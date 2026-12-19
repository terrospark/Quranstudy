// Quran Lock self-lock: wakes at the Lock Start Time, at 23:59, and when an
// early unlock ends, and puts the shield up or down to match the rules.
import DeviceActivity
import Foundation

class DeviceActivityMonitorExtension: DeviceActivityMonitor {
  override func intervalDidStart(for activity: DeviceActivityName) {
    super.intervalDidStart(for: activity)
    LockStore().applyShield()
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
  }
}
