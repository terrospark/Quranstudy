// The microphone side of the listener. AVAudioEngine's input tap is converted to 16 kHz mono Float32 into a 4 s ring
// buffer; every 250 ms a timer takes the last <= 3 s and, unless it is under 1 s or silent, runs it through the
// model on a serial queue (a tick is skipped while the previous one is still running). Each window becomes one
// SymbolEvent on a sample-count clock: ms of audio since listening started, as tools/recite/make_fixtures.py.
//
// Privacy: audio lives only in this process's memory and only while listening. Nothing is written, logged or sent;
// JS receives symbols only. On stop the ring buffer and the working window are zeroed.
import AVFoundation
import Foundation

enum StopReason: String {
  case interrupted
  case audio
  case model
}

/// The last 4 s of 16 kHz audio and the count of samples since listening started (the event clock).
private final class SampleRing {
  static let capacity = 4 * ReciteModel.sampleRate

  private var samples = [Float](repeating: 0, count: SampleRing.capacity)
  private var total = 0
  private var lastAppend: UInt64 = 0
  private let lock = NSLock()

  func reset() {
    lock.lock()
    defer { lock.unlock() }
    for i in 0..<samples.count { samples[i] = 0 }
    total = 0
    lastAppend = 0
  }

  func append(_ source: UnsafePointer<Float>, count: Int) {
    guard count > 0 else { return }
    lock.lock()
    defer { lock.unlock() }
    let cap = Self.capacity
    let skip = max(0, count - cap)  // only the newest `cap` samples can be kept
    var write = (total + skip) % cap
    var remaining = count - skip
    var read = skip
    samples.withUnsafeMutableBufferPointer { ring in
      while remaining > 0 {
        let n = min(remaining, cap - write)
        (ring.baseAddress! + write).update(from: source + read, count: n)
        write = (write + n) % cap
        read += n
        remaining -= n
      }
    }
    total += count
    lastAppend = DispatchTime.now().uptimeNanoseconds
  }

  /// How many samples have arrived, and the uptime of the newest.
  func status() -> (total: Int, lastAppend: UInt64) {
    lock.lock()
    defer { lock.unlock() }
    return (total, lastAppend)
  }

  /// Copies the `count` samples that start at absolute sample `start` (they must still be in the ring) into `dest`.
  func copy(start: Int, count: Int, into dest: UnsafeMutablePointer<Float>) -> Bool {
    lock.lock()
    defer { lock.unlock() }
    guard start >= 0, count >= 0, start + count <= total, total - start <= Self.capacity else { return false }
    let cap = Self.capacity
    var read = start % cap
    var written = 0
    samples.withUnsafeBufferPointer { ring in
      while written < count {
        let n = min(count - written, cap - read)
        (dest + written).update(from: ring.baseAddress! + read, count: n)
        read = (read + n) % cap
        written += n
      }
    }
    return true
  }
}

final class ReciteListener {
  /// Every analysed window, as a SymbolEvent dictionary.
  var onSymbols: (([String: Any]) -> Void)?
  /// Listening stopped by itself (not by stop()).
  var onStopped: ((StopReason) -> Void)?

  private static let hopMs = 250
  private static let msPerSample = 1000.0 / Double(ReciteModel.sampleRate)

  private let workQueue = DispatchQueue(label: "org.alameenfoundation.jariya.recite.work", qos: .userInitiated)
  private let timerQueue = DispatchQueue(label: "org.alameenfoundation.jariya.recite.timer", qos: .userInitiated)
  private let control = NSLock()  // start / stop
  private let state = NSLock()    // listening, generation, busy

  // Touched only on workQueue.
  private var model: ReciteModel?
  private var padded: [Float] = []

  // Guarded by `state`.
  private var listening = false
  private var generation = 0
  private var busy = false
  private var clockOrigin: UInt64 = 0  // uptime just before the engine started: wall time 0 of the event clock

  // Guarded by `control`.
  private var engine: AVAudioEngine?
  private var timer: DispatchSourceTimer?
  private var observers: [NSObjectProtocol] = []

  // The tap runs on one audio thread at a time.
  private let ring = SampleRing()
  private var converter: AVAudioConverter?
  private var converted: AVAudioPCMBuffer?
  private let outputFormat = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: Double(ReciteModel.sampleRate),
                                           channels: 1, interleaved: false)!

  // MARK: - Model

  /// Loads the model once. False on any failure (missing or malformed resource, unexpected model output).
  func prepare(_ done: @escaping (Bool) -> Void) {
    workQueue.async { done(self.loadModel()) }
  }

  /// On workQueue.
  private func loadModel() -> Bool {
    if model != nil { return true }
    do {
      model = try ReciteModel()
      return true
    } catch {
      #if DEBUG
      NSLog("[JariyaRecite] model failed to load: %@", String(describing: error))
      #endif
      return false
    }
  }

  // MARK: - Microphone permission

  static func micPermission() -> String {
    if #available(iOS 17.0, *) {
      switch AVAudioApplication.shared.recordPermission {
      case .granted: return "granted"
      case .denied: return "denied"
      default: return "undetermined"
      }
    }
    switch AVAudioSession.sharedInstance().recordPermission {
    case .granted: return "granted"
    case .denied: return "denied"
    default: return "undetermined"
    }
  }

  static func requestMic(_ done: @escaping (Bool) -> Void) {
    if #available(iOS 17.0, *) {
      AVAudioApplication.requestRecordPermission(completionHandler: done)
    } else {
      AVAudioSession.sharedInstance().requestRecordPermission(done)
    }
  }

  // MARK: - Start / stop

  /// Starts the microphone and the model. Throws when either cannot start; nothing is left running then.
  func start() throws {
    control.lock()
    defer { control.unlock() }
    if isListening { return }

    guard workQueue.sync(execute: { loadModel() }) else { throw ReciteFailure.model("the model could not load") }
    guard Self.micPermission() == "granted" else { throw ReciteFailure.permission }

    let session = AVAudioSession.sharedInstance()
    do {
      try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker])
      try session.setActive(true)
    } catch {
      throw ReciteFailure.audio("the audio session would not start: \(error.localizedDescription)")
    }

    // A new generation before anything runs: callbacks from an earlier session (a late notification, a window
    // still being decoded) carry an older number and are ignored.
    state.lock()
    generation += 1
    let gen = generation
    clockOrigin = DispatchTime.now().uptimeNanoseconds
    state.unlock()

    let engine = AVAudioEngine()
    do {
      try startEngine(engine, generation: gen)
    } catch {
      engine.inputNode.removeTap(onBus: 0)
      engine.stop()
      try? session.setActive(false, options: .notifyOthersOnDeactivation)
      throw error
    }
    self.engine = engine

    state.lock()
    listening = true
    busy = false
    state.unlock()

    observe(engine: engine, generation: gen)
    let timer = DispatchSource.makeTimerSource(queue: timerQueue)
    timer.schedule(deadline: .now() + .milliseconds(Self.hopMs), repeating: .milliseconds(Self.hopMs),
                   leeway: .milliseconds(10))
    timer.setEventHandler { [weak self] in self?.fire(generation: gen) }
    timer.resume()
    self.timer = timer
  }

  /// Stops listening (safe when not listening) and wipes the audio held in memory.
  func stop() {
    _ = halt(generation: nil)
  }

  var isListening: Bool {
    state.lock()
    defer { state.unlock() }
    return listening
  }

  /// Stops everything; true if it was listening. With a generation, only if that session is still the current one.
  private func halt(generation only: Int?) -> Bool {
    control.lock()
    defer { control.unlock() }

    state.lock()
    if let only, only != generation {
      state.unlock()
      return false
    }
    let wasListening = listening
    listening = false
    generation += 1  // events from a window still being decoded are dropped
    state.unlock()

    timer?.cancel()
    timer = nil
    for o in observers { NotificationCenter.default.removeObserver(o) }
    observers = []
    if let engine {
      engine.inputNode.removeTap(onBus: 0)
      engine.stop()
    }
    engine = nil

    ring.reset()
    workQueue.async {
      for i in 0..<self.padded.count { self.padded[i] = 0 }
    }
    if wasListening {
      try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
    return wasListening
  }

  /// Session `gen` stops by itself (interruption, audio failure, model failure); JS is told once. Always called
  /// asynchronously, never from workQueue or under a lock, so it cannot wait on a start() that waits on workQueue.
  private func stopped(_ reason: StopReason, generation gen: Int) {
    DispatchQueue.global(qos: .userInitiated).async { [weak self] in
      guard let self else { return }
      if self.halt(generation: gen) { self.onStopped?(reason) }
    }
  }

  private func startEngine(_ engine: AVAudioEngine, generation gen: Int) throws {
    let input = engine.inputNode
    let inputFormat = input.outputFormat(forBus: 0)
    guard inputFormat.sampleRate > 0, inputFormat.channelCount > 0 else {
      throw ReciteFailure.audio("no microphone input")
    }
    guard let converter = AVAudioConverter(from: inputFormat, to: outputFormat) else {
      throw ReciteFailure.audio("cannot convert \(inputFormat) to 16 kHz mono")
    }
    converter.downmix = true
    self.converter = converter
    converted = nil
    ring.reset()

    input.installTap(onBus: 0, bufferSize: 4096, format: inputFormat) { [weak self] buffer, _ in
      self?.receive(buffer, generation: gen)
    }
    engine.prepare()
    do {
      try engine.start()
    } catch {
      throw ReciteFailure.audio("the audio engine would not start: \(error.localizedDescription)")
    }
  }

  private func observe(engine: AVAudioEngine, generation gen: Int) {
    let center = NotificationCenter.default
    let session = AVAudioSession.sharedInstance()
    observers = [
      center.addObserver(forName: AVAudioSession.interruptionNotification, object: session, queue: nil) {
        [weak self] note in
        let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
        if raw.flatMap(AVAudioSession.InterruptionType.init(rawValue:)) == .began {
          self?.stopped(.interrupted, generation: gen)
        }
      },
      center.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: session, queue: nil) {
        [weak self] _ in self?.stopped(.audio, generation: gen)
      },
      // A route or format change (headphones in or out) stops the engine; JS may start again.
      center.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil) {
        [weak self] _ in self?.stopped(.audio, generation: gen)
      },
    ]
  }

  // MARK: - Audio in

  /// On the audio tap's thread: convert to 16 kHz mono and keep it in the ring.
  private func receive(_ buffer: AVAudioPCMBuffer, generation gen: Int) {
    guard let converter, buffer.frameLength > 0 else { return }
    let ratio = outputFormat.sampleRate / buffer.format.sampleRate
    let capacity = AVAudioFrameCount((Double(buffer.frameLength) * ratio).rounded(.up)) + 64
    if converted == nil || converted!.frameCapacity < capacity {
      converted = AVAudioPCMBuffer(pcmFormat: outputFormat, frameCapacity: capacity)
    }
    guard let out = converted else { return }
    out.frameLength = 0

    var fed = false
    var error: NSError?
    let status = converter.convert(to: out, error: &error) { _, inputStatus in
      if fed {
        inputStatus.pointee = .noDataNow
        return nil
      }
      fed = true
      inputStatus.pointee = .haveData
      return buffer
    }
    if status == .error {
      stopped(.audio, generation: gen)
      return
    }
    if let data = out.floatChannelData, out.frameLength > 0 {
      ring.append(data[0], count: Int(out.frameLength))
      // The converted copy is only a staging area: wipe it so audio stays in the ring alone.
      data[0].update(repeating: 0, count: Int(out.frameLength))
    }
  }

  // MARK: - Ticks

  /// On timerQueue, every 250 ms.
  private func fire(generation gen: Int) {
    state.lock()
    guard listening, generation == gen, !busy else {
      state.unlock()
      return  // stopped, or the previous window is still being decoded: skip this tick
    }
    busy = true
    state.unlock()

    workQueue.async {
      self.tick(generation: gen)
      self.state.lock()
      self.busy = false
      self.state.unlock()
    }
  }

  /// On workQueue: take the newest <= 3 s and decode it, exactly as make_fixtures.py simulate_stream.
  private func tick(generation gen: Int) {
    #if DEBUG
    let tickStart = DispatchTime.now().uptimeNanoseconds
    #endif
    guard let model else { return }
    let status = ring.status()
    let total = status.total
    guard total >= ReciteModel.minWindowSamples else { return }
    let count = min(total, ReciteModel.windowSamples)
    let start = total - count
    let lead = ReciteModel.lead

    // The working buffer is [lead zeros | window | lead zeros]; it is reallocated only while the first 3 s fill.
    if padded.count != count + 2 * lead {
      padded = [Float](repeating: 0, count: count + 2 * lead)
    }
    let copied = padded.withUnsafeMutableBufferPointer { ring.copy(start: start, count: count, into: $0.baseAddress! + lead) }
    guard copied else { return }

    var sum = 0.0
    for i in lead..<(lead + count) {
      let v = Double(padded[i])
      sum += v * v
    }
    guard (sum / Double(count)).squareRoot() >= ReciteModel.silenceRms else { return }

    let decoded: DecodedWindow
    do {
      decoded = try model.decode(padded: padded)
    } catch {
      #if DEBUG
      NSLog("[JariyaRecite] decode failed: %@", String(describing: error))
      #endif
      stopped(.model, generation: gen)
      return
    }

    // Sample clock, as pipeline.py run_window: start // 16 ms, end = start + len / 16.
    let windowStartMs = Double(start / (ReciteModel.sampleRate / 1000))
    let windowEndMs = windowStartMs + Double(count) * Self.msPerSample
    let symbols: [[String: Any]] = decoded.symbols.map {
      ["s": $0.symbol, "p": Double($0.p), "tMs": windowStartMs + $0.ms]
    }
    // emittedMs: wall time since the same start, so emittedMs - windowEndMs is buffering plus decode lag.
    guard let origin = currentOrigin(gen) else { return }
    let emittedMs = Double(DispatchTime.now().uptimeNanoseconds &- origin) / 1e6
    onSymbols?([
      "windowStartMs": windowStartMs,
      "windowEndMs": windowEndMs,
      "emittedMs": emittedMs,
      "symbols": symbols,
    ])

    #if DEBUG
    let now = DispatchTime.now().uptimeNanoseconds
    let tickMs = Double(now - tickStart) / 1e6
    let sinceLastAudioMs = Double(now &- status.lastAppend) / 1e6
    let behindMs = emittedMs - windowEndMs
    NSLog("[JariyaRecite] tick mel=%.1fms ort=%.1fms ctc=%.2fms total=%.1fms lastAudio=%.1fms behind=%.1fms samples=%ld",
          decoded.melMs, decoded.ortMs, decoded.ctcMs, tickMs, sinceLastAudioMs, behindMs, count + 2 * lead)
    #endif
  }

  /// The event clock's origin while session `gen` is still listening; nil once it has stopped.
  private func currentOrigin(_ gen: Int) -> UInt64? {
    state.lock()
    defer { state.unlock() }
    return listening && generation == gen ? clockOrigin : nil
  }
}
