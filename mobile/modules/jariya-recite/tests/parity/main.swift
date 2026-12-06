// Parity test: the portable Swift core (ios/Core) against the Python reference fixtures in this folder.
// Run from the module folder (see run.sh); exits 1 when any tolerance is exceeded.
import Foundation

let melTolerance: Float = 1e-3
let pTolerance: Float = 1e-4
let msTolerance = 0.5

func readBytes(_ path: String) -> Data {
    guard let data = FileManager.default.contents(atPath: path) else {
        print("FAIL cannot read \(path)")
        exit(1)
    }
    return data
}

func floats(_ data: Data) -> [Float] {
    data.withUnsafeBytes { raw in
        (0..<data.count / 4).map { Float(bitPattern: UInt32(littleEndian: raw.loadUnaligned(fromByteOffset: $0 * 4, as: UInt32.self))) }
    }
}

/// A fixture with a 4-byte little-endian uint32 frame count, then float32 values.
func framed(_ path: String) -> (frames: Int, values: [Float]) {
    let data = readBytes(path)
    let frames = data.withUnsafeBytes { Int(UInt32(littleEndian: $0.loadUnaligned(as: UInt32.self))) }
    return (frames, floats(data.dropFirst(4)))
}

var failed = false
func check(_ ok: Bool, _ message: String) {
    print((ok ? "ok   " : "FAIL ") + message)
    if !ok { failed = true }
}

// MARK: log-mel

let filters = floats(readBytes("ios/Resources/mel_filters.f32"))
let melIn = floats(readBytes("tests/parity/mel_in.f32"))
let melOut = framed("tests/parity/mel_out.f32")
let logMel = LogMel(filters: filters)
let mel = logMel.compute(melIn)

check(mel.frames == melOut.frames, "mel frames \(mel.frames) == \(melOut.frames)")
if mel.values.count == melOut.values.count {
    let melErr = zip(mel.values, melOut.values).map { abs($0 - $1) }.max() ?? 0
    check(melErr <= melTolerance, "mel max abs error \(melErr) <= \(melTolerance)")
} else {
    check(false, "mel value count \(mel.values.count) == \(melOut.values.count)")
}

var times: [Double] = []
for _ in 0..<20 {
    let start = Date()
    _ = logMel.compute(melIn)
    times.append(Date().timeIntervalSince(start) * 1000)
}
times.sort()
let seconds = Double(melIn.count) / 16000
print(String(format: "mel time for %.1f s: median %.2f ms, best %.2f ms (20 runs)", seconds, times[times.count / 2], times[0]))

// MARK: CTC greedy

struct Expected: Decodable {
    struct Symbol: Decodable { let s: String; let p: Float; let ms: Double }
    let frames: Int
    let symbols: [Symbol]
}

let phonemes = try JSONDecoder().decode([String].self, from: readBytes("ios/Resources/phonemes.json"))
let ctcIn = framed("tests/parity/ctc_in.f32")
let expected = try JSONDecoder().decode(Expected.self, from: readBytes("tests/parity/ctc_out.json"))
let classes = phonemes.count + 1
check(ctcIn.frames == expected.frames && ctcIn.values.count == ctcIn.frames * classes,
      "ctc input \(ctcIn.frames) x \(classes)")

let got = ctcIn.values.withUnsafeBufferPointer {
    ctcGreedy($0, frames: ctcIn.frames, classes: classes, symbols: phonemes)
}
let gotSymbols = got.map(\.symbol).joined(separator: " ")
let wantSymbols = expected.symbols.map(\.s).joined(separator: " ")
check(gotSymbols == wantSymbols, "ctc symbols identical (\(got.count) of \(expected.symbols.count))")
if got.count == expected.symbols.count {
    let pErr = zip(got, expected.symbols).map { abs($0.p - $1.p) }.max() ?? 0
    let msErr = zip(got, expected.symbols).map { abs($0.ms - $1.ms) }.max() ?? 0
    check(pErr <= pTolerance, "ctc p max abs error \(pErr) <= \(pTolerance)")
    check(msErr <= msTolerance, "ctc ms max abs error \(msErr) <= \(msTolerance)")
}

print(failed ? "PARITY FAIL" : "PARITY PASS")
exit(failed ? 1 : 0)
