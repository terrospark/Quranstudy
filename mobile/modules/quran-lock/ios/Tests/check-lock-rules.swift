// Runs the Swift LockRules over every case in ../Shared/lock-rules-cases.json and exits non-zero on
// the first mismatch report. The TypeScript copy (src/features/quranLock/self/rules.ts) is checked
// against the same file by jest, so the two cannot drift apart unnoticed.
//
// Needs only Foundation and LockRules.swift (no Screen Time frameworks). Run from mobile/:
//   swiftc -parse-as-library -o /tmp/check-lock-rules \
//     modules/quran-lock/ios/Shared/LockRules.swift modules/quran-lock/ios/Tests/check-lock-rules.swift
//   /tmp/check-lock-rules modules/quran-lock/ios/Shared/lock-rules-cases.json
// The iOS jobs in codemagic.yaml do this before the build.
import Foundation

struct CaseFile: Decodable {
  let cases: [Case]
}

struct Case: Decodable {
  let name: String
  let state: SelfLockState
  let now: LockNow
  let expect: Expect
}

struct Expect: Decodable {
  let shouldShield: Bool
  let unlocksLeft: Int
  let nextWakeMs: Double?
  let tap: Tap?

  // `nextWakeMs: null` is a real expectation (no wake), but a missing key means "not checked".
  let checksNextWake: Bool

  struct Tap: Decodable {
    let result: EarlyTap
    let state: SelfLockState
  }

  enum Keys: String, CodingKey { case shouldShield, unlocksLeft, nextWakeMs, tap }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    shouldShield = try c.decode(Bool.self, forKey: .shouldShield)
    unlocksLeft = try c.decode(Int.self, forKey: .unlocksLeft)
    checksNextWake = c.contains(.nextWakeMs)
    nextWakeMs = try c.decodeIfPresent(Double.self, forKey: .nextWakeMs)
    tap = try c.decodeIfPresent(Tap.self, forKey: .tap)
  }
}

@main
struct CheckLockRules {
  static func main() {
    let args = CommandLine.arguments
    guard args.count == 2 else {
      print("usage: check-lock-rules <path to lock-rules-cases.json>")
      exit(2)
    }
    let file: CaseFile
    do {
      let data = try Data(contentsOf: URL(fileURLWithPath: args[1]))
      file = try JSONDecoder().decode(CaseFile.self, from: data)
    } catch {
      print("Could not read the cases: \(error)")
      exit(2)
    }

    var failures = 0
    func check<T: Equatable>(_ name: String, _ what: String, _ got: T, _ want: T) {
      if got != want {
        print("FAIL \(name): \(what) was \(got), expected \(want)")
        failures += 1
      }
    }

    for c in file.cases {
      check(c.name, "shouldShield", LockRules.shouldShield(c.state, c.now), c.expect.shouldShield)
      check(c.name, "unlocksLeft", LockRules.unlocksLeft(c.state, c.now), c.expect.unlocksLeft)
      if c.expect.checksNextWake {
        check(c.name, "nextWakeMs", LockRules.nextWakeMs(c.state, c.now), c.expect.nextWakeMs)
      }
      if let tap = c.expect.tap {
        let out = LockRules.tapEarlyUnlock(c.state, c.now)
        check(c.name, "tap result", out.result, tap.result)
        check(c.name, "tap state", out.state, tap.state)
      }
    }

    if failures > 0 {
      print("\(failures) mismatch(es) in \(file.cases.count) cases")
      exit(1)
    }
    print("All \(file.cases.count) lock rule cases pass")
  }
}
