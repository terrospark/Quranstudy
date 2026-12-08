// CTC best-path decode, exactly as tools/recite/pipeline.py ctc_greedy. Foundation only, so it also builds on Linux.
import Foundation

struct CtcSymbol {
    let symbol: String
    /// exp(logprob) at the first frame of the symbol's run.
    let p: Float
    /// Centre of that frame in ms, relative to the start of the unpadded window: (t + 0.5) * 20 - 400.
    let ms: Double
}

private let ctcBlank = 0
private let ctcFrameMs = 20.0
private let ctcLeadMs = 400.0

/// Argmax per frame, repeats collapsed, blanks dropped. `logprobs` is row-major [frames][classes], class 0 = blank,
/// class i = symbols[i - 1].
func ctcGreedy(_ logprobs: UnsafeBufferPointer<Float>, frames: Int, classes: Int, symbols: [String]) -> [CtcSymbol] {
    precondition(classes == symbols.count + 1 && logprobs.count >= frames * classes, "logprobs shape mismatch")
    var out: [CtcSymbol] = []
    var prev = ctcBlank
    for t in 0..<frames {
        let row = t * classes
        var best = 0  // first maximum wins, as numpy argmax
        for i in 1..<classes where logprobs[row + i] > logprobs[row + best] { best = i }
        if best != prev && best != ctcBlank {
            out.append(CtcSymbol(symbol: symbols[best - 1], p: exp(logprobs[row + best]),
                                 ms: (Double(t) + 0.5) * ctcFrameMs - ctcLeadMs))
        }
        prev = best
    }
    return out
}
