package com.jariya.recite

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtLoggingLevel
import ai.onnxruntime.OrtSession
import java.io.InputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.nio.LongBuffer
import java.util.Locale
import java.util.zip.Inflater
import java.util.zip.InflaterInputStream
import org.json.JSONArray

/** What went wrong, in words for the log and the JS error; never holds audio. */
class ReciteFailure(message: String) : Exception(message)

/** Opens one bundled file by its path under ios/Resources (the app's assets on a phone, a folder in the tests). */
typealias Resources = (String) -> InputStream

/** A surah's reference file (raw DEFLATE, as tools/recite/build_reference.py writes it) as JSON text; 0 = the openers. */
fun readReference(open: Resources, chapter: Int): String {
  if (chapter !in 0..114) throw ReciteFailure("reference: no chapter $chapter")
  val name = String.format(Locale.ROOT, "reference/%03d.json.deflate", chapter)
  val inflater = Inflater(true) // no zlib header
  try {
    return InflaterInputStream(open(name), inflater).use { it.readBytes().toString(Charsets.UTF_8) }
  } finally {
    inflater.end()
  }
}

/**
 * The bundled tajweed-v2 phoneme model, the log-mel tables and the 42 symbols: ios/ReciteModel.swift in Kotlin. One
 * call runs a window as tools/recite/pipeline.py run_window does. Construction checks everything and throws on any
 * mismatch, so a bad file means "unavailable" rather than wrong answers. Not thread-safe.
 */
class ReciteModel(open: Resources) : AutoCloseable {
  private val symbols: List<String>
  private val logMel: LogMel
  private val env = OrtEnvironment.getEnvironment()
  private val session: OrtSession

  init {
    val filterBytes = open("mel_filters.f32").use { it.readBytes() }
    val filterCount = LogMel.BINS * LogMel.FREQS
    if (filterBytes.size != filterCount * 4) {
      throw ReciteFailure("model: mel_filters.f32 has ${filterBytes.size} bytes, expected ${filterCount * 4}")
    }
    val filters = FloatArray(filterCount)
    ByteBuffer.wrap(filterBytes).order(ByteOrder.LITTLE_ENDIAN).asFloatBuffer().get(filters)
    logMel = LogMel(filters)

    val list = JSONArray(open("phonemes.json").use { it.readBytes().toString(Charsets.UTF_8) })
    symbols = List(list.length()) { list.getString(it) }
    if (symbols.size != EXPECTED_SYMBOLS || symbols.any { it.isEmpty() }) {
      throw ReciteFailure("model: phonemes.json is not $EXPECTED_SYMBOLS symbols")
    }

    val bytes = open("tajweed-v2-int8.onnx").use { it.readBytes() }
    session = OrtSession.SessionOptions().use { options ->
      options.setIntraOpNumThreads(2)
      options.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT)
      options.setSessionLogLevel(OrtLoggingLevel.ORT_LOGGING_LEVEL_WARNING)
      env.createSession(bytes, options)
    }
    try {
      if (session.inputNames != setOf(MEL, RIWAYA)) {
        throw ReciteFailure("model: the inputs are ${session.inputNames}, expected $MEL and $RIWAYA")
      }
      if (OUTPUT !in session.outputNames) {
        throw ReciteFailure("model: the outputs are ${session.outputNames}, expected $OUTPUT")
      }
      // One second of silence through the whole path: checks the output's shape and warms the model up.
      decode(FloatArray(MIN_WINDOW_SAMPLES + 2 * LEAD))
    } catch (e: Throwable) {
      session.close()
      throw e
    }
  }

  /** Runs one window that already has [LEAD] zeros either side. */
  fun decode(padded: FloatArray): List<CtcSymbol> {
    if (padded.size <= 2 * LEAD + 200) throw ReciteFailure("model: window too short")
    val mel = logMel.compute(padded)
    return run(mel.values, mel.frames) { logprobs, frames, classes -> ctcGreedy(logprobs, frames, classes, symbols) }
  }

  /** The model alone, on a log-mel of [frames] frames. */
  internal fun <T> run(mel: FloatArray, frames: Int, use: (FloatBuffer, Int, Int) -> T): T {
    // Direct memory: the runtime reads it in place instead of copying it.
    val input = ByteBuffer.allocateDirect(mel.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer()
    input.put(mel)
    input.rewind()
    OnnxTensor.createTensor(env, input, longArrayOf(1, LogMel.BINS.toLong(), frames.toLong())).use { melTensor ->
      OnnxTensor.createTensor(env, LongBuffer.wrap(longArrayOf(RIWAYA_HAFS)), longArrayOf(1)).use { riwaya ->
        session.run(mapOf(MEL to melTensor, RIWAYA to riwaya), setOf(OUTPUT)).use { result ->
          val out = result.get(0) as? OnnxTensor ?: throw ReciteFailure("model: the output is not a tensor")
          val shape = out.info.shape
          if (shape.size != 3 || shape[0] != 1L || shape[2] != symbols.size + 1L) {
            throw ReciteFailure("model: output shape ${shape.contentToString()}")
          }
          val logprobs = out.floatBuffer ?: throw ReciteFailure("model: the output is not float32")
          return use(logprobs, shape[1].toInt(), shape[2].toInt())
        }
      }
    }
  }

  override fun close() = session.close()

  companion object {
    const val SAMPLE_RATE = 16000
    const val LEAD = 6400 // 0.4 s of zeros either side of a window (pipeline.py LEAD)
    const val WINDOW_SAMPLES = 40000 // WINDOW_S 2.5
    const val MIN_WINDOW_SAMPLES = 16000 // MIN_WINDOW_S 1.0
    const val SILENCE_RMS = 0.005

    // The voice gate (pipeline.py VoiceGate).
    const val VOICE_FRAME_SAMPLES = 320 // 20 ms
    const val VOICE_FLOOR_FRAMES = 250 // 5 s of frames
    const val VOICE_RATIO = 2.5
    const val VOICE_WARMUP_SAMPLES = 16000L
    const val SETTLE_SAMPLES = 9600L // 600 ms

    private const val EXPECTED_SYMBOLS = 42
    private const val RIWAYA_HAFS = 0L
    private const val MEL = "mel"
    private const val RIWAYA = "riwaya"
    private const val OUTPUT = "logprobs"
  }
}
