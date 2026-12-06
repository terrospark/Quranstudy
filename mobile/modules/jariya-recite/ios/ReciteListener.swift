// The microphone side of the listener. AVAudioEngine's input (a sink node, ~20 ms buffers; a tap as fallback) is converted to 16 kHz mono Float32 into a 4 s ring
// buffer; every 250 ms a timer takes the last <= 2.5 s and, unless it is under 1 s or silent, runs it through the
// model on a serial queue (a tick is skipped while the previous one is still running). Each window becomes one
// SymbolEvent on a sample-count clock: ms of audio since listening started, as tools/recite/make_fixtures.py.
//
// Threads: start, stop and every self-stop run on one serial control queue, in call order, never on the JS thread.
// Listening stops by itself on an interruption, a media-services reset, an engine configuration change, the app going
// to the background, about 1 s without audio, or a model failure; the app's audio session is then put back as it was.
//
// Privacy: audio lives only in this process's memory and only while listening. Nothing is written, logged or sent;
// JS receives symbols only. On stop the ring buffer and the working window are zeroed.
import AVFoundation
import Foundation
import UIKit

enum StopReason: String {
  case interrupted
  case audio
  case model
  case quiet  // no voice for quietStopNs: listening ends by itself to save battery
}

/// The last 4 s of 16 kHz audio and the count of samples since listening started (the event clock).
private final class SampleRing {
  static let capacity = 4 * ReciteModel.sampleRate

  private var samples = [Float](repeating: 0, count: SampleRing.capacity)
  private var total = 0
  private var lastAppend: UInt64 = 0
  private var origin: UInt64 = 0  // uptime (ns) when the first kept sample was captured: time 0 of the event clock
  private var session: Int?  // the generation allowed to append; nil while not listening
  private let lock = NSLock()

  /// Wipes the audio and admits appends from `session` only (nil: from nobody).
  func reset(session: Int?) {
    lock.lock()
    defer { lock.unlock() }
    for i in 0..<samples.count { samples[i] = 0 }
    total = 0
    lastAppend = 0
    origin = 0
    self.session = session
  }

  /// Ignored unless `session` is the admitted one: checked under the same lock as reset, so a late tap callback can
  /// never put audio back after a stop.
  /// `capturedNs`: uptime at which the first of these samples reached the microphone (from the buffer's host time).
  func append(_ source: UnsafePointer<Float>, count: Int, capturedNs: UInt64, session: Int) {
    guard count > 0 else { return }
    lock.lock()
    defer { lock.unlock() }
    guard self.session == session else { return }
    if total == 0 { origin = capturedNs }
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

  /// Uptime (ns) when the first sample was captured; 0 before any audio.
  func originNs() -> UInt64 {
    lock.lock()
    defer { lock.unlock() }
    return origin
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

/// One listening session's converter and staging buffer. The tap closure owns it, so a session never touches another
/// session's converter; the lock serialises the tap thread against halt()'s reset.
private final class TapConverter {
  private let lock = NSLock()
  private let converter: AVAudioConverter
  private let outputFormat: AVAudioFormat
  private var staging: AVAudioPCMBuffer?

  init(converter: AVAudioConverter, outputFormat: AVAudioFormat) {
    self.converter = converter
    self.outputFormat = outputFormat
  }

  /// Converts `buffer` to 16 kHz mono and hands the samples to `sink`. False on a conversion error.
  func convert(_ buffer: AVAudioPCMBuffer, into sink: (UnsafePointer<Float>, Int) -> Void) -> Bool {
    lock.lock()
    defer { lock.unlock() }
    let ratio = outputFormat.sampleRate / buffer.format.sampleRate
    let capacity = AVAudioFrameCount((Double(buffer.frameLength) * ratio).rounded(.up)) + 64
    if staging == nil || staging!.frameCapacity < capacity {
      staging = AVAudioPCMBuffer(pcmFormat: outputFormat, frameCapacity: capacity)
    }
    guard let out = staging else { return true }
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
    if status == .error { return false }
    if let data = out.floatChannelData, out.frameLength > 0 {
      sink(data[0], Int(out.frameLength))
      // The converted copy is only a staging area: wipe it so audio stays in the ring alone.
      data[0].update(repeating: 0, count: Int(out.frameLength))
    }
    return true
  }

  /// Drops the converter's internal state (it may hold a few ms of audio) and the staging buffer.
  func reset() {
    lock.lock()
    defer { lock.unlock() }
    converter.reset()
    if let out = staging, let data = out.floatChannelData {
      data[0].update(repeating: 0, count: Int(out.frameCapacity))
    }
    staging = nil
  }
}

/// The audio session as the app had it before listening, put back afterwards (expo-audio sets its own mode only once
/// per process, so a leftover .playAndRecord would keep later playback on the speaker instead of Bluetooth).
private struct SavedAudioSession {
  let category: AVAudioSession.Category
  let mode: AVAudioSession.Mode
  let options: AVAudioSession.CategoryOptions
}

/// Whether a hop needs the model: pipeline.py VoiceGate, frame for frame. A 20 ms frame is voice when it is above
/// SILENCE_RMS and VOICE_RATIO times the quietest frame of the last 5 s (the room's own noise). After the last voice,
/// the model runs on until a window has ended SETTLE_MS later, so the words' ends are heard; then hops reuse the last
/// run's symbols until there is new voice. Only workQueue touches it.
private struct VoiceGate {
  private var recent = [Double](repeating: 0, count: ReciteModel.voiceFloorFrames)
  private var recentCount = 0
  private var recentNext = 0
  private(set) var scanned = 0
  private(set) var lastVoiceEnd: Int?
  private var lastRunEnd: Int?

  /// Measures every whole frame in [scanned, end); `window` holds the samples [windowStart, end).
  mutating func scan(_ window: UnsafePointer<Float>, windowStart: Int, end: Int) {
    let frame = ReciteModel.voiceFrameSamples
    if scanned < windowStart { scanned = windowStart }  // fell behind the ring (a long stall): measure what is left
    while scanned + frame <= end {
      var sum = 0.0
      let base = window + (scanned - windowStart)
      for i in 0..<frame {
        let v = Double(base[i])
        sum += v * v
      }
      let rms = (sum / Double(frame)).squareRoot()
      recent[recentNext] = rms
      recentNext = (recentNext + 1) % recent.count
      recentCount = min(recentCount + 1, recent.count)
      scanned += frame
      var floor = Double.infinity
      for i in 0..<recentCount { floor = min(floor, recent[i]) }
      if rms >= max(ReciteModel.silenceRms, ReciteModel.voiceRatio * floor) { lastVoiceEnd = scanned }
    }
  }

  func shouldRun() -> Bool {
    guard scanned >= ReciteModel.voiceWarmupSamples, let lastRunEnd else { return true }
    guard let lastVoiceEnd else { return false }
    return lastVoiceEnd + ReciteModel.settleSamples > lastRunEnd
  }

  mutating func ran(end: Int) { lastRunEnd = end }
}

final class ReciteListener {
  /// Every analysed window, as a SymbolEvent dictionary.
  var onSymbols: (([String: Any]) -> Void)?
  /// Listening stopped by itself (not by stop()).
  var onStopped: ((StopReason) -> Void)?

  private static let hopMs = 250
  private static let msPerSample = 1000.0 / Double(ReciteModel.sampleRate)
  /// No audio for this long while listening means the input died without telling us.
  private static let stallNs: UInt64 = 1_000_000_000
  private static let zeros = [Float](repeating: 0, count: 4096)
  /// After a correction finishes playing, the microphone stays muted this much longer (the room's echo).
  private static let muteTailNs: UInt64 = 300_000_000

  /// No voice for this long: listening stops by itself (StopReason.quiet), so a forgotten microphone does not run on.
  private static let quietStopSamples = 30 * ReciteModel.sampleRate

  /// start() runs here (JariyaReciteModule puts its AsyncFunction on this queue), and so does every halt, so starts
  /// and stops happen strictly in call order and never on the JS thread.
  let controlQueue = DispatchQueue(label: "org.alameenfoundation.jariya.recite.control", qos: .userInitiated)
  /// Set on controlQueue only, so code can tell whether it is running there (without trapping when it is not).
  private static let controlKey = DispatchSpecificKey<Bool>()
  private let workQueue = DispatchQueue(label: "org.alameenfoundation.jariya.recite.work", qos: .userInitiated)
  private let timerQueue = DispatchQueue(label: "org.alameenfoundation.jariya.recite.timer", qos: .userInitiated)
  private let state = NSLock()  // the fields below it; never held across slow work

  // Touched only on workQueue.
  private var model: ReciteModel?
  private var padded: [Float] = []
  /// workQueue only. Reset with every session (`gateSession`), so a new session never reuses the last one's floor.
  private var gate = VoiceGate()
  /// Uptime (ns) before which captured audio is replaced by silence: a correction is playing. Read on the audio
  /// thread without a lock (a stale read only mutes or unmutes one ~20 ms buffer late).
  private var muteUntilNs: UInt64 = 0
  /// Main queue only: the correction being played, kept alive until it ends.
  private var correction: AVAudioPlayer?
  private var gateSession = -1
  /// The last model run's symbols on the event clock (ms), carried onto hops that skip the model.
  private var lastSymbols: [(s: String, p: Double, tMs: Double)]?

  // Guarded by `state`.
  private var listening = false
  private var generation = 0
  private var busyGeneration: Int?  // the generation whose window is being decoded, if any
  private var listeningSince: UInt64 = 0  // uptime when listening began (the stall watchdog's floor)
  private var pendingStops = 0  // stop() calls whose halt has not run yet

  // Touched only on controlQueue.
  private var engine: AVAudioEngine?
  private var timer: DispatchSourceTimer?
  private var observers: [NSObjectProtocol] = []
  private var tapConverter: TapConverter?
  private var savedSession: SavedAudioSession?  // set while the audio session is ours

  private let ring = SampleRing()
  private let outputFormat = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: Double(ReciteModel.sampleRate),
                                           channels: 1, interleaved: false)!

  init() {
    controlQueue.setSpecific(key: Self.controlKey, value: true)
  }

  private var onControlQueue: Bool { DispatchQueue.getSpecific(key: Self.controlKey) == true }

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

  /// Starts the microphone and the model, then calls `done` with nil, or with the failure (and then nothing is left
  /// running and the audio session is as it was). Calls `done` with nil without listening when stop() was called after
  /// this start was (its halt is queued behind this call).
  ///
  /// Runs on controlQueue: JariyaReciteModule puts its AsyncFunction there. Expo runs an AsyncFunction inline instead
  /// when the runtime has no async scheduler; then this re-dispatches onto controlQueue rather than trapping. Either
  /// way the work is enqueued on the calling thread at call time, so it stays in call order with every stop().
  func start(_ done: @escaping (Error?) -> Void) {
    guard onControlQueue else {
      controlQueue.async { self.start(done) }
      return
    }
    do {
      try startOnControlQueue()
      done(nil)
    } catch {
      done(error)
    }
  }

  /// On controlQueue (start(_:) makes sure of it).
  private func startOnControlQueue() throws {
    if isListening || stopPending { return }

    guard workQueue.sync(execute: { loadModel() }) else { throw ReciteFailure.model("the model could not load") }
    guard Self.micPermission() == "granted" else { throw ReciteFailure.permission }
    if stopPending { return }

    let session = AVAudioSession.sharedInstance()
    savedSession = SavedAudioSession(category: session.category, mode: session.mode, options: session.categoryOptions)
    do {
      try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker])
      // Small hardware buffers so audio reaches the ring every ~20 ms rather than in 100 ms tap chunks (20 rather than
      // 10 ms halves the wake-ups for ~5 ms of latency). A hint only.
      try? session.setPreferredIOBufferDuration(0.02)
      try session.setActive(true)
    } catch {
      halt(generation: nil)
      throw ReciteFailure.audio("the audio session would not start: \(error.localizedDescription)")
    }

    // A new generation before anything runs: callbacks from an earlier session (a late notification, a window
    // still being decoded, a late tap buffer) carry an older number and are ignored.
    state.lock()
    generation += 1
    let gen = generation
    state.unlock()

    let engine = AVAudioEngine()
    self.engine = engine
    // Observers first, so an interruption or reset that lands while the engine starts is not missed.
    observe(engine: engine, generation: gen)
    do {
      try startEngine(engine, generation: gen)
    } catch {
      halt(generation: nil)
      throw error
    }
    if stopPending {
      halt(generation: nil)
      return
    }

    // An interruption or reset that arrived while the engine started has queued its halt(generation: gen) behind
    // this call: it runs next and reports the stop to JS.
    state.lock()
    listening = true
    listeningSince = DispatchTime.now().uptimeNanoseconds
    state.unlock()

    let timer = DispatchSource.makeTimerSource(queue: timerQueue)
    timer.schedule(deadline: .now() + .milliseconds(Self.hopMs), repeating: .milliseconds(Self.hopMs),
                   leeway: .milliseconds(10))
    timer.setEventHandler { [weak self] in self?.fire(generation: gen) }
    timer.resume()
    self.timer = timer
  }

  /// Any thread, returns at once (the JS thread calls it). The halt runs on controlQueue after any start already
  /// queued, which sees the pending stop and does not leave the microphone on.
  /// Plays a word's recording (a reciter correcting the learner) through the listening audio session, with the
  /// microphone muted for its length plus muteTailNs. `done(true)` once it has played, `done(false)` if it could not
  /// (not listening, download or decode failed). Never throws.
  func playCorrection(_ url: URL, _ done: @escaping (Bool) -> Void) {
    let task = URLSession.shared.dataTask(with: url) { [weak self] data, response, _ in
      let okStatus = (response as? HTTPURLResponse).map { (200..<300).contains($0.statusCode) } ?? true
      DispatchQueue.main.async {
        guard let self, let data, okStatus, self.isListening,
              let player = try? AVAudioPlayer(data: data), player.duration > 0 else {
          done(false)
          return
        }
        self.correction?.stop()
        self.correction = player
        let lengthNs = UInt64(player.duration * 1e9)
        self.muteUntilNs = DispatchTime.now().uptimeNanoseconds + lengthNs + Self.muteTailNs
        guard player.play() else {
          self.muteUntilNs = 0
          self.correction = nil
          done(false)
          return
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + player.duration) { [weak self] in
          if self?.correction === player { self?.correction = nil }
          done(true)
        }
      }
    }
    task.resume()
  }

  func stop() {
    state.lock()
    pendingStops += 1
    state.unlock()
    controlQueue.async {
      self.halt(generation: nil)
      self.state.lock()
      self.pendingStops -= 1
      self.state.unlock()
    }
  }

  var isListening: Bool {
    state.lock()
    defer { state.unlock() }
    return listening
  }

  private var stopPending: Bool {
    state.lock()
    defer { state.unlock() }
    return pendingStops > 0
  }

  /// On controlQueue. Stops everything and puts the audio session back; true if it was listening. With a generation,
  /// only if that session is still the current one.
  /// Every caller is on controlQueue; should one ever not be, the halt is re-dispatched there (reporting false at once)
  /// rather than trapping.
  @discardableResult
  private func halt(generation only: Int?) -> Bool {
    guard onControlQueue else {
      controlQueue.async { self.halt(generation: only) }
      return false
    }
    state.lock()
    if let only, only != generation {
      state.unlock()
      return false
    }
    let wasListening = listening
    listening = false
    generation += 1  // events from a window still being decoded, and late tap buffers, are dropped
    state.unlock()

    ring.reset(session: nil)
    muteUntilNs = 0
    DispatchQueue.main.async { [weak self] in
      self?.correction?.stop()
      self?.correction = nil
    }
    timer?.cancel()
    timer = nil
    for o in observers { NotificationCenter.default.removeObserver(o) }
    observers = []
    if let engine {
      engine.inputNode.removeTap(onBus: 0)
      engine.stop()
    }
    engine = nil
    tapConverter?.reset()
    tapConverter = nil
    ring.reset(session: nil)  // again, after the tap is gone
    workQueue.async {
      for i in 0..<self.padded.count { self.padded[i] = 0 }
      self.gate = VoiceGate()
      self.lastSymbols = nil
    }

    if let saved = savedSession {
      savedSession = nil
      let session = AVAudioSession.sharedInstance()
      try? session.setCategory(saved.category, mode: saved.mode, options: saved.options)
      try? session.setActive(false, options: .notifyOthersOnDeactivation)
    }
    return wasListening
  }

  /// Session `gen` stops by itself (interruption, backgrounding, stall, audio or model failure); JS is told once.
  /// Asynchronous, so it is safe from any thread, including the tap, workQueue and notification callbacks.
  private func stopped(_ reason: StopReason, generation gen: Int) {
    controlQueue.async { [weak self] in
      guard let self else { return }
      if self.halt(generation: gen) { self.onStopped?(reason) }
    }
  }

  /// On controlQueue.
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
    let tap = TapConverter(converter: converter, outputFormat: outputFormat)
    tapConverter = tap
    ring.reset(session: gen)

    // A sink node gets every hardware buffer (~20 ms) as it is captured; a tap delivers 100 ms or more at a time,
    // which made every word light up later. The tap stays as the fallback should the sink not start.
    let sink = AVAudioSinkNode { [weak self] timestamp, frameCount, bufferList -> OSStatus in
      guard let self, frameCount > 0,
            let buffer = AVAudioPCMBuffer(pcmFormat: inputFormat, bufferListNoCopy: bufferList, deallocator: nil)
      else { return noErr }
      buffer.frameLength = min(frameCount, buffer.frameCapacity)
      self.receive(buffer, capturedNs: ReciteListener.capturedNs(timestamp.pointee), converter: tap, generation: gen)
      return noErr
    }
    engine.attach(sink)
    engine.connect(input, to: sink, format: inputFormat)
    engine.prepare()
    do {
      try engine.start()
      return
    } catch {
      NSLog("[JariyaRecite] sink node would not start (%@); using a tap", error.localizedDescription)
      engine.stop()
      engine.detach(sink)
    }

    input.installTap(onBus: 0, bufferSize: 4096, format: inputFormat) { [weak self] buffer, when in
      self?.receive(buffer, capturedNs: ReciteListener.capturedNs(when.audioTimeStamp), converter: tap, generation: gen)
    }
    engine.prepare()
    do {
      try engine.start()
    } catch {
      throw ReciteFailure.audio("the audio engine would not start: \(error.localizedDescription)")
    }
  }

  /// The uptime (ns) of a buffer's first sample, from its host time; now when the buffer has none.
  private static func capturedNs(_ ts: AudioTimeStamp) -> UInt64 {
    guard ts.mFlags.contains(.hostTimeValid), ts.mHostTime != 0 else { return DispatchTime.now().uptimeNanoseconds }
    return UInt64(AVAudioTime.seconds(forHostTime: ts.mHostTime) * 1e9)
  }

  /// On controlQueue, before the engine starts.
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
      // The app has the audio background mode (for playback), so the microphone would otherwise keep running.
      center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: nil) {
        [weak self] _ in self?.stopped(.interrupted, generation: gen)
      },
    ]
  }

  // MARK: - Audio in

  /// On the audio tap's thread: convert to 16 kHz mono and keep it in the ring, only while session `gen` listens.
  private func receive(_ buffer: AVAudioPCMBuffer, capturedNs: UInt64, converter: TapConverter, generation gen: Int) {
    guard buffer.frameLength > 0, isCurrent(gen) else { return }
    let muted = capturedNs < muteUntilNs
    let ok = converter.convert(buffer) { samples, count in
      if muted {
        // The reciter is playing through the speaker: the ring gets silence, so the playback is never heard as the
        // learner saying the word. The clock still moves on.
        Self.zeros.withUnsafeBufferPointer { zeros in
          var left = count
          while left > 0 {
            let n = min(left, zeros.count)
            ring.append(zeros.baseAddress!, count: n, capturedNs: capturedNs, session: gen)
            left -= n
          }
        }
      } else {
        ring.append(samples, count: count, capturedNs: capturedNs, session: gen)
      }
    }
    if !ok { stopped(.audio, generation: gen) }
  }

  private func isCurrent(_ gen: Int) -> Bool {
    state.lock()
    defer { state.unlock() }
    return listening && generation == gen
  }

  // MARK: - Ticks

  /// On timerQueue, every 250 ms.
  private func fire(generation gen: Int) {
    state.lock()
    guard listening, generation == gen else {
      state.unlock()
      return  // stopped
    }
    let since = listeningSince
    state.unlock()

    // Stall watchdog: the input can die without a notification (the engine stops, buffers stop coming).
    let lastAudio = max(ring.status().lastAppend, since)
    let now = DispatchTime.now().uptimeNanoseconds
    if now > lastAudio, now - lastAudio > Self.stallNs {
      #if DEBUG
      NSLog("[JariyaRecite] no audio for %.0f ms: stopping", Double(now - lastAudio) / 1e6)
      #endif
      stopped(.audio, generation: gen)
      return
    }

    state.lock()
    guard listening, generation == gen, busyGeneration == nil else {
      state.unlock()
      return  // stopped, or a window is still being decoded: skip this tick
    }
    busyGeneration = gen
    state.unlock()

    workQueue.async {
      self.tick(generation: gen)
      self.state.lock()
      if self.busyGeneration == gen { self.busyGeneration = nil }  // only this generation's tick clears its flag
      self.state.unlock()
    }
  }

  /// On workQueue: take the newest <= 2.5 s and decode it, exactly as make_fixtures.py simulate_stream.
  private func tick(generation gen: Int) {
    #if DEBUG
    let tickStart = DispatchTime.now().uptimeNanoseconds
    #endif
    guard let model else { return }
    if gateSession != gen {
      gate = VoiceGate()
      lastSymbols = nil
      gateSession = gen
    }
    let status = ring.status()
    let total = status.total
    guard total > 0 else { return }
    let count = min(total, ReciteModel.windowSamples)
    let start = total - count
    let lead = ReciteModel.lead

    // The working buffer is [lead zeros | window | lead zeros]; it is reallocated only while the first 2.5 s fill.
    if padded.count != count + 2 * lead {
      padded = [Float](repeating: 0, count: count + 2 * lead)
    }
    let copied = padded.withUnsafeMutableBufferPointer { ring.copy(start: start, count: count, into: $0.baseAddress! + lead) }
    guard copied else { return }

    padded.withUnsafeBufferPointer { gate.scan($0.baseAddress! + lead, windowStart: start, end: total) }
    if total - (gate.lastVoiceEnd ?? 0) > Self.quietStopSamples {
      stopped(.quiet, generation: gen)
      return
    }
    guard total >= ReciteModel.minWindowSamples else { return }

    var sum = 0.0
    for i in lead..<(lead + count) {
      let v = Double(padded[i])
      sum += v * v
    }
    guard (sum / Double(count)).squareRoot() >= ReciteModel.silenceRms else { return }

    // Sample clock, as pipeline.py run_window: start // 16 ms, end = start + len / 16.
    let windowStartMs = Double(start / (ReciteModel.sampleRate / 1000))
    let windowEndMs = windowStartMs + Double(count) * Self.msPerSample

    // No new voice since the last run had settled: that run's symbols still inside this window go out again, on this
    // window (pipeline.py carry), so the tracker's stable bound moves on without the model.
    if let last = lastSymbols, !gate.shouldRun() {
      emit(gen, windowStartMs: windowStartMs, windowEndMs: windowEndMs,
           symbols: last.filter { $0.tMs >= windowStartMs }.map { ["s": $0.s, "p": $0.p, "tMs": $0.tMs] as [String: Any] })
      return
    }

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

    gate.ran(end: total)
    let run = decoded.symbols.map { (s: $0.symbol, p: Double($0.p), tMs: windowStartMs + $0.ms) }
    lastSymbols = run
    let emittedMs = emit(gen, windowStartMs: windowStartMs, windowEndMs: windowEndMs,
                         symbols: run.map { ["s": $0.s, "p": $0.p, "tMs": $0.tMs] as [String: Any] })

    #if DEBUG
    let now = DispatchTime.now().uptimeNanoseconds
    let tickMs = Double(now - tickStart) / 1e6
    let sinceLastAudioMs = Double(now &- status.lastAppend) / 1e6
    let behindMs = (emittedMs ?? windowEndMs) - windowEndMs
    NSLog("[JariyaRecite] tick mel=%.1fms ort=%.1fms ctc=%.2fms total=%.1fms lastAudio=%.1fms behind=%.1fms samples=%ld",
          decoded.melMs, decoded.ortMs, decoded.ctcMs, tickMs, sinceLastAudioMs, behindMs, count + 2 * lead)
    #endif
  }

  /// Sends one SymbolEvent; returns its emittedMs, or nil when session `gen` has stopped meanwhile.
  /// emittedMs: wall time since the first captured sample, the same origin as the sample clock, so
  /// emittedMs - windowEndMs is the true capture-to-event lag.
  @discardableResult
  private func emit(_ gen: Int, windowStartMs: Double, windowEndMs: Double, symbols: [[String: Any]]) -> Double? {
    guard isCurrent(gen) else { return nil }
    let emittedMs = Double(DispatchTime.now().uptimeNanoseconds &- ring.originNs()) / 1e6
    onSymbols?([
      "windowStartMs": windowStartMs,
      "windowEndMs": windowEndMs,
      "emittedMs": emittedMs,
      "symbols": symbols,
    ])
    return emittedMs
  }

}
