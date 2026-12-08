// Whisper 80-bin log-mel, exactly as faster-whisper 1.2.1 FeatureExtractor(feature_size=80) with padding=0
// (tools/recite/pipeline.py log_mel). Foundation and the standard library only, so it also builds on Linux.
import Foundation

struct LogMel {
    static let bins = 80
    static let nFFT = 400
    static let hop = 160
    static let maxFrames = 3000
    private static let freqs = nFFT / 2 + 1  // 201 one-sided DFT bins
    private static let lanes = 8             // nFFT is a multiple of this

    private let filters: [Float]          // [bins][freqs], row-major: the bundled mel_filters.f32
    private let filterSpans: [Range<Int>] // per mel bin, the DFT bins where its triangle is non-zero
    private let window: [Float]           // periodic Hann: np.hanning(401)[:-1]
    private let cosTable: [Float]         // [freqs][nFFT]: cos(2πkn/N)
    private let sinTable: [Float]         // [freqs][nFFT]: sin(2πkn/N)

    init(filters: [Float]) {
        precondition(filters.count == Self.bins * Self.freqs, "mel filters must be \(Self.bins) x \(Self.freqs)")
        self.filters = filters
        filterSpans = (0..<Self.bins).map { m in
            let row = filters[(m * Self.freqs)..<((m + 1) * Self.freqs)]
            guard let lo = row.firstIndex(where: { $0 != 0 }), let hi = row.lastIndex(where: { $0 != 0 }) else {
                return 0..<0
            }
            return (lo - m * Self.freqs)..<(hi - m * Self.freqs + 1)
        }
        let n = Self.nFFT
        window = (0..<n).map { Float(0.5 - 0.5 * cos(2 * Double.pi * Double($0) / Double(n))) }
        var c = [Float](repeating: 0, count: Self.freqs * n)
        var s = c
        for k in 0..<Self.freqs {
            for i in 0..<n {
                let angle = 2 * Double.pi * Double(k * i % n) / Double(n)
                c[k * n + i] = Float(cos(angle))
                s[k * n + i] = Float(sin(angle))
            }
        }
        cosTable = c
        sinTable = s
    }

    /// Log-mel of already padded 16 kHz samples. Returns row-major [bins][frames], frames even and at most 3000.
    func compute(_ samples: [Float]) -> (values: [Float], frames: Int) {
        let n = Self.nFFT, freqs = Self.freqs, bins = Self.bins
        precondition(samples.count > n / 2, "need more than \(n / 2) samples")

        // Centre the frames: reflect-pad n/2 samples each side (numpy "reflect" does not repeat the edge sample).
        let half = n / 2, count = samples.count
        var padded = [Float](repeating: 0, count: count + n)
        for i in 0..<half {
            padded[i] = samples[half - i]
            padded[half + count + i] = samples[count - 2 - i]
        }
        padded.replaceSubrange(half..<(half + count), with: samples)

        // STFT frames; faster-whisper drops the last one. The max for the floor is taken over all of them.
        let stftFrames = count / Self.hop
        var logSpec = [Float](repeating: 0, count: stftFrames * bins)  // [frame][bin]
        var frame = [Float](repeating: 0, count: n)
        var power = [Float](repeating: 0, count: freqs)
        var maxLog = -Float.infinity

        padded.withUnsafeBufferPointer { padded in
        cosTable.withUnsafeBufferPointer { cosT in
        sinTable.withUnsafeBufferPointer { sinT in
        filters.withUnsafeBufferPointer { filters in
        window.withUnsafeBufferPointer { window in
            for t in 0..<stftFrames {
                let start = t * Self.hop
                for i in 0..<n { frame[i] = padded[start + i] * window[i] }
                frame.withUnsafeBufferPointer { x in
                    for k in 0..<freqs {
                        let re = Self.dot(x.baseAddress!, cosT.baseAddress! + k * n, count: n)
                        let im = Self.dot(x.baseAddress!, sinT.baseAddress! + k * n, count: n)
                        power[k] = re * re + im * im
                    }
                }
                for m in 0..<bins {
                    var sum: Float = 0
                    let row = m * freqs
                    for k in filterSpans[m] { sum += filters[row + k] * power[k] }
                    let value = log10(max(sum, 1e-10))
                    logSpec[t * bins + m] = value
                    maxLog = max(maxLog, value)
                }
            }
        }}}}}

        let frames = min(Self.maxFrames, stftFrames / 2 * 2)
        let floor = maxLog - 8
        var values = [Float](repeating: 0, count: bins * frames)
        for m in 0..<bins {
            for t in 0..<frames {
                values[m * frames + t] = (max(logSpec[t * bins + m], floor) + 4) / 4
            }
        }
        return (values, frames)
    }

    /// Dot product of `count` Floats (a multiple of `lanes`), eight lanes at a time.
    @inline(__always)
    private static func dot(_ a: UnsafePointer<Float>, _ b: UnsafePointer<Float>, count: Int) -> Float {
        let a = UnsafeRawPointer(a), b = UnsafeRawPointer(b)
        var acc = SIMD8<Float>()
        for i in stride(from: 0, to: count, by: lanes) {
            let offset = i * MemoryLayout<Float>.size
            acc += a.loadUnaligned(fromByteOffset: offset, as: SIMD8<Float>.self)
                * b.loadUnaligned(fromByteOffset: offset, as: SIMD8<Float>.self)
        }
        return acc.sum()
    }
}
