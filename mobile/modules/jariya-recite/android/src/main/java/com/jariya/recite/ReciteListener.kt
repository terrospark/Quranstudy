package com.jariya.recite

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioRecordingConfiguration
import android.media.AudioTimestamp
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.system.Os
import android.util.Log
import java.util.concurrent.Callable
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import kotlin.math.max
import kotlin.math.min

/**
 * Listens to the microphone and turns the newest 2.5 s into phoneme symbols every 250 ms: ios/ReciteListener.swift for
 * Android, rule for rule. Audio stays in memory while listening and is wiped on every stop: never written, logged or
 * sent.
 */
class ReciteListener(private val context: Context, private val resources: Resources) {
  /** Why listening stopped by itself; the values are the JS StoppedReason. */
  enum class StopReason(val value: String) {
    INTERRUPTED("interrupted"),
    AUDIO("audio"),
    MODEL("model"),
    QUIET("quiet"),
  }

  /** Every analysed window, as a SymbolEvent. */
  @Volatile var onSymbols: ((Map<String, Any?>) -> Unit)? = null

  /** Listening stopped by itself (not by [stop]). */
  @Volatile var onStopped: ((StopReason) -> Unit)? = null

  @Volatile private var controlThread: Thread? = null

  /** [start], and every halt, run here, so starts and stops happen strictly in call order, off the JS thread. */
  val control: ExecutorService = Executors.newSingleThreadExecutor { r ->
    Thread(r, "jariya-recite-control").also { controlThread = it }
  }
  private val work = Executors.newSingleThreadExecutor { r -> Thread(r, "jariya-recite-work") }
  private val timers = Executors.newSingleThreadScheduledExecutor { r -> Thread(r, "jariya-recite-timer") }
  private val main = Handler(Looper.getMainLooper())
  private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

  // Touched only on the work thread.
  private var model: ReciteModel? = null
  private var padded = FloatArray(0)
  private var gate = VoiceGate()
  private var gateSession = -1
  private class TimedSymbol(val s: String, val p: Double, val tMs: Double)
  /** The last model run's symbols on the event clock, carried onto hops that skip the model. */
  private var lastSymbols: List<TimedSymbol>? = null

  // Guarded by `state`, which is never held across slow work.
  private val state = Any()
  private var listening = false
  private var generation = 0
  private var busyGeneration: Int? = null // the generation whose window is being decoded, if any
  private var listeningSince = 0L // System.nanoTime when listening began (the stall watchdog's floor)
  private var pendingStops = 0 // stop() calls whose halt has not run yet

  // Touched only on the control thread.
  private var microphone: Microphone? = null
  private var timer: ScheduledFuture<*>? = null
  private var releaseFocus: (() -> Unit)? = null

  /** Audio captured before this (System.nanoTime) is replaced by silence: a correction is playing. */
  @Volatile private var muteUntilNs = 0L

  /** Main thread only. */
  private var correction: Correction? = null

  private val ring = SampleRing()

  // Model

  /** Loads the model once; false on any failure. */
  fun prepare(done: (Boolean) -> Unit) {
    if (!enqueue(work) { done(loadModel()) }) done(false)
  }

  /** On the work thread. Catches everything: a phone the runtime cannot load on is "unavailable", not a crash. */
  private fun loadModel(): Boolean {
    if (model != null) return true
    return try {
      // Before the engine is first touched, or it reports its use to Microsoft (onnxruntime docs/Privacy.md).
      Os.setenv("ORT_DISABLE_TELEMETRY", "1", true)
      model = ReciteModel(resources)
      true
    } catch (e: Throwable) {
      Log.w(TAG, "the model failed to load", e)
      false
    }
  }

  // Start and stop

  /**
   * Starts the microphone and the model, then calls [done] with null, or with the failure (and then nothing is left
   * running). Null without listening when [stop] was called after this start was: its halt is queued behind this call.
   */
  fun start(done: (Throwable?) -> Unit) {
    if (Thread.currentThread() !== controlThread) {
      if (!enqueue(control) { start(done) }) done(ReciteFailure("the listener is closed"))
      return
    }
    val failure = try {
      startOnControl()
      null
    } catch (e: Throwable) {
      e
    }
    done(failure)
  }

  private fun startOnControl() {
    if (isListening || stopPending) return
    if (!work.submit(Callable { loadModel() }).get()) throw ReciteFailure("model: the model could not load")
    if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      throw ReciteFailure("the microphone is not allowed")
    }
    if (stopPending) return

    // A new generation before anything runs: whatever an earlier session still has on its way carries an older number.
    val gen = synchronized(state) { ++generation }
    try {
      takeFocus(gen)
      ring.reset(gen)
      microphone = Microphone(gen).also { it.start() }
    } catch (e: Throwable) {
      halt(null)
      throw e
    }
    if (stopPending) {
      halt(null)
      return
    }
    // A stop of its own that arrived meanwhile has queued its halt behind this call: it runs next and tells JS.
    synchronized(state) {
      listening = true
      listeningSince = System.nanoTime()
    }
    timer = timers.scheduleWithFixedDelay({ fire(gen) }, HOP_MS, HOP_MS, TimeUnit.MILLISECONDS)
  }

  /** Any thread, returns at once. A start already queued sees the pending stop and leaves no microphone on. */
  fun stop() {
    synchronized(state) { pendingStops++ }
    enqueue(control) {
      try {
        halt(null)
      } finally {
        synchronized(state) { pendingStops-- }
      }
    }
  }

  /** The app left the front. Queued behind a start still under way, so that one is stopped as well. */
  fun leftForeground() {
    enqueue(control) { if (halt(null)) onStopped?.invoke(StopReason.INTERRUPTED) }
  }

  /** The module is going away: stops, frees the model and ends the threads. */
  fun close() {
    onSymbols = null
    onStopped = null
    stop()
    enqueue(control) {
      timers.shutdownNow()
      enqueue(work) {
        model?.close()
        model = null
      }
      work.shutdown()
    }
    control.shutdown()
  }

  val isListening: Boolean get() = synchronized(state) { listening }
  private val stopPending: Boolean get() = synchronized(state) { pendingStops > 0 }
  private fun isCurrent(gen: Int): Boolean = synchronized(state) { listening && generation == gen }

  /** On the control thread. Stops everything; true if it was listening. With [only], only if that is still current. */
  private fun halt(only: Int?): Boolean {
    val wasListening = synchronized(state) {
      if (only != null && only != generation) return false
      val was = listening
      listening = false
      generation++
      was
    }
    ring.reset(null)
    muteUntilNs = 0
    main.post { correction?.finish(false) }
    timer?.cancel(false)
    timer = null
    microphone?.stop()
    microphone = null
    ring.reset(null) // again, now the microphone is gone
    enqueue(work) {
      padded.fill(0f)
      gate = VoiceGate()
      lastSymbols = null
    }
    releaseFocus?.invoke()
    releaseFocus = null
    return wasListening
  }

  /** Session [gen] stops by itself; JS is told once. Asynchronous, so safe from any thread. */
  private fun stopped(reason: StopReason, gen: Int) {
    enqueue(control) { if (halt(gen)) onStopped?.invoke(reason) }
  }

  /** False when the listener has been closed. */
  private fun enqueue(on: ExecutorService, block: () -> Unit): Boolean = try {
    on.execute(block)
    true
  } catch (e: RejectedExecutionException) {
    false
  }

  // Audio focus: other sound pauses while listening, and a call or another app's sound stops the listening.

  @Suppress("DEPRECATION") // the calls before Android 8
  private fun takeFocus(gen: Int) {
    val listener = AudioManager.OnAudioFocusChangeListener { change ->
      if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
        stopped(StopReason.INTERRUPTED, gen)
      }
    }
    val answer = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        .setAudioAttributes(SPEECH)
        .setOnAudioFocusChangeListener(listener, main)
        .build()
      releaseFocus = { audioManager.abandonAudioFocusRequest(request) }
      audioManager.requestAudioFocus(request)
    } else {
      releaseFocus = { audioManager.abandonAudioFocus(listener) }
      audioManager.requestAudioFocus(listener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
    }
    if (answer != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) throw ReciteFailure("audio: another app is using the sound")
  }

  // Audio in

  /** One session's microphone: 16 kHz mono, read 20 ms at a time on its own thread, which also frees it. */
  private inner class Microphone(private val gen: Int) {
    @Volatile private var stopping = false
    private val record = open()
    private val thread = Thread({ read() }, "jariya-recite-audio")
    private var unwatch: (() -> Unit)? = null

    // MIC, not VOICE_RECOGNITION: that source is specified without gain, which leaves quiet speech under SILENCE_RMS.
    @SuppressLint("MissingPermission") // startOnControl has checked it
    private fun open(): AudioRecord {
      val least = AudioRecord.getMinBufferSize(ReciteModel.SAMPLE_RATE, CHANNEL, ENCODING)
      if (least <= 0) throw ReciteFailure("audio: no 16 kHz microphone input")
      val bytes = max(least, ReciteModel.SAMPLE_RATE) // at least half a second of 16-bit samples
      val record = AudioRecord(MediaRecorder.AudioSource.MIC, ReciteModel.SAMPLE_RATE, CHANNEL, ENCODING, bytes)
      if (record.state != AudioRecord.STATE_INITIALIZED) {
        record.release()
        throw ReciteFailure("audio: the microphone would not open")
      }
      return record
    }

    fun start() {
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) watchSilencing()
        record.startRecording()
        if (record.recordingState != AudioRecord.RECORDSTATE_RECORDING) {
          throw ReciteFailure("audio: the microphone would not start")
        }
      } catch (e: Throwable) {
        unwatch?.invoke()
        record.release()
        throw e
      }
      thread.start()
    }

    fun stop() {
      stopping = true
      unwatch?.invoke()
      try {
        record.stop() // also ends a read that is waiting
      } catch (e: IllegalStateException) {
        // already freed by its thread
      }
      thread.join(1000)
    }

    /** Android gives an app silence, without an error, when another one takes the microphone (a call, an assistant). */
    @android.annotation.TargetApi(Build.VERSION_CODES.Q)
    private fun watchSilencing() {
      val callback = object : AudioManager.AudioRecordingCallback() {
        override fun onRecordingConfigChanged(configs: List<AudioRecordingConfiguration>) {
          if (!stopping && configs.any { it.isClientSilenced }) stopped(StopReason.INTERRUPTED, gen)
        }
      }
      record.registerAudioRecordingCallback({ it.run() }, callback)
      unwatch = {
        try {
          record.unregisterAudioRecordingCallback(callback)
        } catch (e: RuntimeException) {
          // already gone
        }
      }
    }

    private fun read() {
      Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
      val shorts = ShortArray(READ_SAMPLES)
      val floats = FloatArray(READ_SAMPLES)
      val timestamp = AudioTimestamp()
      var frames = 0L
      try {
        while (!stopping) {
          val n = record.read(shorts, 0, shorts.size)
          if (stopping) break
          if (n <= 0) {
            stopped(StopReason.AUDIO, gen)
            break
          }
          val now = System.nanoTime()
          val captured = capturedNs(timestamp, frames, n, now)
          frames += n
          for (i in 0 until n) floats[i] = shorts[i] / 32768f
          if (isCurrent(gen)) ring.append(floats, n, captured, now, gen, muted = captured < muteUntilNs)
        }
      } catch (e: RuntimeException) {
        if (!stopping) stopped(StopReason.AUDIO, gen)
      } finally {
        shorts.fill(0)
        floats.fill(0f)
        record.release()
      }
    }

    /** When sample [first] was captured, from the phone's own timestamp when it has a believable one. */
    private fun capturedNs(timestamp: AudioTimestamp, first: Long, count: Int, now: Long): Long {
      if (record.getTimestamp(timestamp, AudioTimestamp.TIMEBASE_MONOTONIC) == AudioRecord.SUCCESS) {
        val at = timestamp.nanoTime + (first - timestamp.framePosition) * NS_PER_SECOND / ReciteModel.SAMPLE_RATE
        if (at in now - NS_PER_SECOND..now) return at
      }
      return now - count * NS_PER_SECOND / ReciteModel.SAMPLE_RATE
    }
  }

  // A correction: the reciter's own recording of a word

  /**
   * Plays a word's recording while listening, with the microphone muted until [MUTE_TAIL_MS] after it ends, so it is
   * never heard as the learner. [done] gets true once it has played, false if it could not. Never throws.
   */
  fun playCorrection(url: String, done: (Boolean) -> Unit) {
    main.post {
      if (!isListening) {
        done(false)
        return@post
      }
      correction?.finish(false)
      val next = Correction(done)
      correction = next
      next.play(url)
    }
  }

  /** On the main thread, all of it. */
  private inner class Correction(private var done: ((Boolean) -> Unit)?) {
    private val player = MediaPlayer()
    private var playing = false
    private val giveUp = Runnable { finish(false) }

    fun play(url: String) {
      try {
        player.setAudioAttributes(SPEECH)
        player.setOnErrorListener { _, _, _ ->
          finish(false)
          true
        }
        player.setOnCompletionListener { finish(true) }
        player.setOnPreparedListener { begin() }
        player.setDataSource(url)
        player.prepareAsync()
        main.postDelayed(giveUp, LOAD_LIMIT_MS)
      } catch (e: Exception) {
        finish(false)
      }
    }

    private fun begin() {
      if (done == null) return
      val lengthMs = player.duration
      if (!isListening || lengthMs <= 0) {
        finish(false)
        return
      }
      main.removeCallbacks(giveUp)
      main.postDelayed(giveUp, lengthMs + LOAD_LIMIT_MS)
      // Until it has really ended: a slow connection can hold it up halfway.
      muteUntilNs = Long.MAX_VALUE
      playing = true
      try {
        player.start()
      } catch (e: IllegalStateException) {
        finish(false)
      }
    }

    fun finish(played: Boolean) {
      val tell = done ?: return
      done = null
      main.removeCallbacks(giveUp)
      if (correction === this) correction = null
      player.release()
      if (playing) muteUntilNs = System.nanoTime() + MUTE_TAIL_MS * 1_000_000
      tell(played)
    }
  }

  // Ticks

  /** On the timer thread, every 250 ms. */
  private fun fire(gen: Int) {
    val since = synchronized(state) {
      if (!listening || generation != gen) return
      listeningSince
    }
    // The input can die without an error (reads that never return).
    val lastAudio = max(ring.status().lastAppend ?: since, since)
    if (System.nanoTime() - lastAudio > STALL_NS) {
      stopped(StopReason.AUDIO, gen)
      return
    }
    synchronized(state) {
      if (!listening || generation != gen || busyGeneration != null) return // still decoding: skip this tick
      busyGeneration = gen
    }
    val queued = enqueue(work) {
      try {
        tick(gen)
      } catch (e: Throwable) {
        Log.w(TAG, "the decode failed", e)
        stopped(StopReason.MODEL, gen)
      } finally {
        endTick(gen)
      }
    }
    if (!queued) endTick(gen)
  }

  /** Only this generation's own tick clears its flag. */
  private fun endTick(gen: Int) = synchronized(state) { if (busyGeneration == gen) busyGeneration = null }

  /** On the work thread: takes the newest 2.5 s or less and decodes it. */
  private fun tick(gen: Int) {
    val model = model ?: return
    if (gateSession != gen) {
      gate = VoiceGate()
      lastSymbols = null
      gateSession = gen
    }
    val total = ring.status().total
    if (total == 0L) return
    val count = min(total, ReciteModel.WINDOW_SAMPLES.toLong()).toInt()
    val start = total - count
    val lead = ReciteModel.LEAD

    // [lead zeros | window | lead zeros]; made anew only while the first 2.5 s fill.
    if (padded.size != count + 2 * lead) padded = FloatArray(count + 2 * lead)
    if (!ring.copy(start, count, padded, lead)) return

    gate.scan(padded, lead, start, total)
    if (total - (gate.lastVoiceEnd ?: 0L) > QUIET_STOP_SAMPLES) {
      stopped(StopReason.QUIET, gen)
      return
    }
    if (total < ReciteModel.MIN_WINDOW_SAMPLES) return
    if (rms(padded, lead, count) < ReciteModel.SILENCE_RMS) return

    val windowStartMs = (start / (ReciteModel.SAMPLE_RATE / 1000)).toDouble()
    val windowEndMs = windowStartMs + count * 1000.0 / ReciteModel.SAMPLE_RATE

    // No new voice since the last run settled: its symbols still inside this window go out again, without the model.
    val last = lastSymbols
    if (last != null && !gate.shouldRun()) {
      emit(gen, windowStartMs, windowEndMs, last.filter { it.tMs >= windowStartMs })
      return
    }
    val run = model.decode(padded).map { TimedSymbol(it.symbol, it.p.toDouble(), windowStartMs + it.ms) }
    gate.ran(total)
    lastSymbols = run
    emit(gen, windowStartMs, windowEndMs, run)
  }

  /** emittedMs shares the sample clock's origin, so emittedMs - windowEndMs is the true capture-to-event lag. */
  private fun emit(gen: Int, windowStartMs: Double, windowEndMs: Double, symbols: List<TimedSymbol>) {
    if (!isCurrent(gen)) return
    onSymbols?.invoke(
      mapOf(
        "windowStartMs" to windowStartMs,
        "windowEndMs" to windowEndMs,
        "emittedMs" to (System.nanoTime() - ring.originNs()) / 1e6,
        "symbols" to symbols.map { mapOf("s" to it.s, "p" to it.p, "tMs" to it.tMs) },
      ),
    )
  }

  private companion object {
    const val TAG = "JariyaRecite"
    const val HOP_MS = 250L
    const val NS_PER_SECOND = 1_000_000_000L
    const val STALL_NS = NS_PER_SECOND
    const val MUTE_TAIL_MS = 300L
    const val LOAD_LIMIT_MS = 20_000L
    const val QUIET_STOP_SAMPLES = 30L * ReciteModel.SAMPLE_RATE
    const val READ_SAMPLES = 320 // 20 ms
    const val CHANNEL = AudioFormat.CHANNEL_IN_MONO
    const val ENCODING = AudioFormat.ENCODING_PCM_16BIT
    val SPEECH: AudioAttributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_MEDIA)
      .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
      .build()
  }
}
