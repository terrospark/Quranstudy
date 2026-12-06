// Debug builds only: times the model on this phone with the CPU and with Core ML, to decide whether Core ML is worth
// shipping. Started from the dev menu ("Recite: time the model"); the report goes to the Metro log. Never in a release.
#if DEBUG
import Foundation

enum ReciteBenchmark {
  private static let fp32URL = URL(string:
    "https://huggingface.co/Hisnlabs/tajweed-v2/resolve/b3b0503d32b4d9a8a0447880b4564fd3e9d69c15/onnx/model-fp32.onnx")!

  /// A plain-text report, one line per variant.
  static func run() throws -> String {
    var lines: [String] = []
    func log(_ s: String) { lines.append(s); NSLog("[recite-bench] %@", s) }

    guard let filtersURL = ReciteResources.url("mel_filters", "f32"),
          let int8URL = ReciteResources.url("tajweed-v2-int8", "onnx") else { return "resources missing" }
    let filterData = try Data(contentsOf: filtersURL)
    var filters = [Float](repeating: 0, count: filterData.count / 4)
    _ = filters.withUnsafeMutableBytes { filterData.copyBytes(to: $0) }
    let mel = LogMel(filters: filters)

    // 2.5 s of speech-like noise (a few harmonics under noise), padded exactly as the listener pads a window.
    var g = SystemRandomNumberGenerator()
    var samples = [Float](repeating: 0, count: ReciteModel.windowSamples + 2 * ReciteModel.lead)
    for i in ReciteModel.lead..<(ReciteModel.lead + ReciteModel.windowSamples) {
      let t = Float(i) / 16000
      samples[i] = 0.1 * sinf(2 * .pi * 180 * t) + 0.05 * sinf(2 * .pi * 720 * t) + Float.random(in: -0.02...0.02, using: &g)
    }
    let t0 = DispatchTime.now().uptimeNanoseconds
    let m = mel.compute(samples)
    log(String(format: "mel (CPU): %.1f ms for %d frames", Double(DispatchTime.now().uptimeNanoseconds - t0) / 1e6, m.frames))

    let fp32 = try cachedFP32(log: log)
    var baseline: [Int]?
    let variants: [(String, URL, String?)] = [
      ("int8 CPU", int8URL, nil),
      ("int8 CoreML all", int8URL, "MLComputeUnitsAll"),
      ("fp32 CPU", fp32, nil),
      ("fp32 CoreML CPU+ANE", fp32, "MLComputeUnitsCPUAndNeuralEngine"),
      ("fp32 CoreML CPU+GPU", fp32, "MLComputeUnitsCPUAndGPU"),
      ("fp32 CoreML all", fp32, "MLComputeUnitsAll"),
    ]
    for (name, url, units) in variants {
      do {
        let c0 = DispatchTime.now().uptimeNanoseconds
        let session = try JROrtSession(modelPath: url.path, intraOpThreads: 2, coreMLUnits: units)
        let load = Double(DispatchTime.now().uptimeNanoseconds - c0) / 1e6
        func once() throws -> JROrtOutput {
          try m.values.withUnsafeBufferPointer {
            try session.run(withMel: $0.baseAddress!, bins: 80, frames: Int64(m.frames), riwaya: NSNumber(value: Int64(0)),
                            outputName: "logprobs")
          }
        }
        _ = try once(); _ = try once()
        var times: [Double] = []
        var out: JROrtOutput?
        for _ in 0..<12 {
          let r0 = DispatchTime.now().uptimeNanoseconds
          out = try once()
          times.append(Double(DispatchTime.now().uptimeNanoseconds - r0) / 1e6)
        }
        times.sort()
        let best = argmax(out!)
        let agree: String
        if let base = baseline, base.count == best.count, !base.isEmpty {
          agree = String(format: "%.0f%%", 100 * Double(zip(base, best).filter { $0 == $1 }.count) / Double(base.count))
        } else {
          baseline = best; agree = "baseline"
        }
        log(String(format: "%@: run median %.1f ms, p90 %.1f ms, load %.0f ms, frames agree %@", name,
                   times[times.count / 2], times[Int(Double(times.count) * 0.9)], load, agree))
      } catch {
        log("\(name): failed: \(error.localizedDescription)")
      }
    }
    return lines.joined(separator: "\n")
  }

  private static func argmax(_ out: JROrtOutput) -> [Int] {
    let shape = out.shape.map(\.intValue)
    guard shape.count == 3 else { return [] }
    let frames = shape[1], classes = shape[2]
    return out.data.withUnsafeBytes { raw in
      let f = raw.bindMemory(to: Float.self)
      return (0..<frames).map { t in
        var bi = 0
        for k in 1..<classes where f[t * classes + k] > f[t * classes + bi] { bi = k }
        return bi
      }
    }
  }

  /// The fp32 model (82 MB) from the same Hugging Face revision as the shipped int8 one, kept in Caches.
  private static func cachedFP32(log: (String) -> Void) throws -> URL {
    let dir = try FileManager.default.url(for: .cachesDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
    let dest = dir.appendingPathComponent("tajweed-v2-fp32.onnx")
    if FileManager.default.fileExists(atPath: dest.path) { return dest }
    log("downloading the fp32 model (82 MB)…")
    final class Outcome: @unchecked Sendable { var error: Error? }
    let outcome = Outcome()
    let done = DispatchSemaphore(value: 0)
    URLSession.shared.downloadTask(with: fp32URL) { tmp, _, error in
      if let tmp {
        do { try FileManager.default.moveItem(at: tmp, to: dest) } catch { outcome.error = error }
      } else {
        outcome.error = error ?? URLError(.unknown)
      }
      done.signal()
    }.resume()
    done.wait()
    if let error = outcome.error { throw error }
    return dest
  }
}
#endif
