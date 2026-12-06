// The bundled tajweed-v2 phoneme model and everything it needs, loaded once: the ORT session (1 intra-op thread),
// the log-mel tables and the 42 symbols. One call runs a window exactly as tools/recite/pipeline.py run_window:
// pad 0.4 s of zeros either side -> 80-bin log-mel -> model (riwaya 0 = Hafs) -> CTC best path.
//
// Everything that would trap in the Core code (LogMel's and ctcGreedy's preconditions) is checked here first, so a
// bad bundle or an unexpected model output fails softly (prepare resolves false / listening stops with 'model').
import Foundation
import onnxruntime_objc

enum ReciteResources {
  /// The pod's resource bundle (JariyaRecite.bundle inside the app), or the app bundle as a fallback.
  static let bundle: Bundle = {
    let candidates = [Bundle(for: ReciteModel.self), Bundle.main]
    for base in candidates {
      if let url = base.url(forResource: "JariyaRecite", withExtension: "bundle"), let b = Bundle(url: url) {
        return b
      }
    }
    return Bundle.main
  }()

  static func url(_ name: String, _ ext: String, subdirectory: String? = nil) -> URL? {
    if let sub = subdirectory, let url = bundle.url(forResource: name, withExtension: ext, subdirectory: sub) {
      return url
    }
    // CocoaPods may also copy a resource folder's files flat into the bundle.
    return bundle.url(forResource: name, withExtension: ext)
  }

  /// A surah's reference file (raw DEFLATE, as tools/recite/build_reference.py writes it) inflated to JSON text.
  /// Chapter 0 holds the openers.
  static func reference(chapter: Int) throws -> String {
    guard (0...114).contains(chapter) else { throw ReciteFailure.reference("no chapter \(chapter)") }
    let name = String(format: "%03d.json", chapter)
    guard let url = url(name, "deflate", subdirectory: "reference") else {
      throw ReciteFailure.reference("\(name).deflate is not in the bundle")
    }
    let raw = try Data(contentsOf: url)
    // Apple's .zlib is raw DEFLATE (RFC 1951, no header): the same stream as zlib wbits -15.
    let inflated = try (raw as NSData).decompressed(using: .zlib) as Data
    guard let text = String(data: inflated, encoding: .utf8) else {
      throw ReciteFailure.reference("\(name) is not UTF-8")
    }
    return text
  }
}

enum ReciteFailure: Error, CustomStringConvertible {
  case model(String)
  case audio(String)
  case reference(String)
  case permission

  var description: String {
    switch self {
    case .model(let m): return "model: \(m)"
    case .audio(let m): return "audio: \(m)"
    case .reference(let m): return "reference: \(m)"
    case .permission: return "the microphone is not allowed"
    }
  }
}

/// One decoded window and how long each stage took (for the DEBUG latency log).
struct DecodedWindow {
  let symbols: [CtcSymbol]
  let melMs: Double
  let ortMs: Double
  let ctcMs: Double
}

final class ReciteModel {
  static let sampleRate = 16000
  static let lead = 6400                 // 0.4 s of zeros either side of a window (pipeline.py LEAD)
  static let windowSamples = 48000       // WINDOW_S 3.0
  static let minWindowSamples = 16000    // MIN_WINDOW_S 1.0
  static let silenceRms = 0.005          // SILENCE_RMS
  static let expectedSymbols = 42
  private static let melBins = 80
  private static let melFreqs = 201      // nFFT / 2 + 1
  private static let riwayaHafs: Int64 = 0

  let symbols: [String]
  private let env: ORTEnv
  private let session: ORTSession
  private let logMel: LogMel
  private let outputName: String
  private let riwaya: ORTValue?

  /// Loads and checks everything; throws on any mismatch rather than trapping later.
  init() throws {
    // Mel filters: 80 x 201 little-endian float32.
    guard let filtersURL = ReciteResources.url("mel_filters", "f32") else {
      throw ReciteFailure.model("mel_filters.f32 is not in the bundle")
    }
    let filterBytes = try Data(contentsOf: filtersURL)
    let filterCount = Self.melBins * Self.melFreqs
    guard filterBytes.count == filterCount * MemoryLayout<Float>.size else {
      throw ReciteFailure.model("mel_filters.f32 has \(filterBytes.count) bytes, expected \(filterCount * 4)")
    }
    var filters = [Float](repeating: 0, count: filterCount)
    _ = filters.withUnsafeMutableBytes { filterBytes.copyBytes(to: $0) }

    // Symbols: index i of the model output is symbols[i - 1]; 0 is the CTC blank.
    guard let phonemesURL = ReciteResources.url("phonemes", "json"),
          let list = try JSONSerialization.jsonObject(with: Data(contentsOf: phonemesURL)) as? [String],
          list.count == Self.expectedSymbols, !list.contains(where: \.isEmpty)
    else {
      throw ReciteFailure.model("phonemes.json is missing or is not \(Self.expectedSymbols) symbols")
    }

    guard let modelURL = ReciteResources.url("tajweed-v2-int8", "onnx") else {
      throw ReciteFailure.model("tajweed-v2-int8.onnx is not in the bundle")
    }
    env = try ORTEnv(loggingLevel: .warning)
    let options = try ORTSessionOptions()
    try options.setIntraOpNumThreads(1)
    try options.setGraphOptimizationLevel(.all)
    session = try ORTSession(env: env, modelPath: modelURL.path, sessionOptions: options)

    let inputs = try session.inputNames()
    guard inputs.contains("mel") else { throw ReciteFailure.model("the model has no 'mel' input") }
    guard let output = try session.outputNames().first else { throw ReciteFailure.model("the model has no output") }
    outputName = output
    if inputs.contains("riwaya") {
      let data = NSMutableData(length: MemoryLayout<Int64>.size)!
      var hafs = Self.riwayaHafs
      data.replaceBytes(in: NSRange(location: 0, length: data.length), withBytes: &hafs)
      riwaya = try ORTValue(tensorData: data, elementType: .int64, shape: [1])
    } else {
      riwaya = nil
    }

    symbols = list
    logMel = LogMel(filters: filters)

    // One second of silence through the whole path: checks the output is [1, frames, 43] and warms ORT up.
    let silence = [Float](repeating: 0, count: Self.minWindowSamples + 2 * Self.lead)
    _ = try decode(padded: silence)
  }

  /// Runs one window that is already padded with `lead` zeros either side.
  func decode(padded: [Float]) throws -> DecodedWindow {
    guard padded.count > 2 * Self.lead + 200 else { throw ReciteFailure.model("window too short") }

    let t0 = DispatchTime.now().uptimeNanoseconds
    let mel = logMel.compute(padded)
    let t1 = DispatchTime.now().uptimeNanoseconds
    guard mel.frames > 0, mel.values.count == Self.melBins * mel.frames else {
      throw ReciteFailure.model("mel has \(mel.values.count) values for \(mel.frames) frames")
    }

    let melData = mel.values.withUnsafeBufferPointer { NSMutableData(bytes: $0.baseAddress, length: $0.count * 4) }
    var feeds: [String: ORTValue] = [
      "mel": try ORTValue(tensorData: melData, elementType: .float,
                          shape: [1, NSNumber(value: Self.melBins), NSNumber(value: mel.frames)])
    ]
    if let riwaya { feeds["riwaya"] = riwaya }
    let outputs = try session.run(withInputs: feeds, outputNames: [outputName], runOptions: nil)
    guard let out = outputs[outputName] else { throw ReciteFailure.model("no output") }
    let shape = try out.tensorTypeAndShapeInfo().shape.map(\.intValue)
    let bytes = try out.tensorData() as Data
    let t2 = DispatchTime.now().uptimeNanoseconds

    guard shape.count == 3, shape[0] == 1 else { throw ReciteFailure.model("output shape \(shape)") }
    let frames = shape[1], classes = shape[2]
    guard classes == symbols.count + 1 else {
      throw ReciteFailure.model("output has \(classes) classes, expected \(symbols.count + 1)")
    }
    guard frames >= 0, bytes.count >= frames * classes * MemoryLayout<Float>.size else {
      throw ReciteFailure.model("output has \(bytes.count) bytes for \(frames) x \(classes)")
    }
    let decoded = bytes.withUnsafeBytes { raw in
      ctcGreedy(raw.bindMemory(to: Float.self), frames: frames, classes: classes, symbols: symbols)
    }
    let t3 = DispatchTime.now().uptimeNanoseconds

    return DecodedWindow(symbols: decoded,
                         melMs: Double(t1 - t0) / 1e6,
                         ortMs: Double(t2 - t1) / 1e6,
                         ctcMs: Double(t3 - t2) / 1e6)
  }
}
