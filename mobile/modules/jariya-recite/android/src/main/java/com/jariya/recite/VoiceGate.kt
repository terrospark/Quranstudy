package com.jariya.recite

import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Whether a hop needs the model: the VoiceGate of ios/ReciteListener.swift and tools/recite/pipeline.py, frame for
 * frame. A 20 ms frame is voice when it is above SILENCE_RMS and VOICE_RATIO times the quietest frame of the last
 * 5 s. After the last voice the model runs on until a window has ended SETTLE_SAMPLES later. Not thread-safe.
 */
class VoiceGate {
  private val recent = DoubleArray(ReciteModel.VOICE_FLOOR_FRAMES)
  private var recentCount = 0
  private var recentNext = 0
  private var scanned = 0L
  private var lastRunEnd: Long? = null
  var lastVoiceEnd: Long? = null
    private set

  /** Measures every whole frame in [scanned, end). The sample at [windowStart] is `samples[offset]`. */
  fun scan(samples: FloatArray, offset: Int, windowStart: Long, end: Long) {
    val frame = ReciteModel.VOICE_FRAME_SAMPLES
    if (scanned < windowStart) scanned = windowStart // fell behind the ring (a long stall)
    while (scanned + frame <= end) {
      val base = offset + (scanned - windowStart).toInt()
      val rms = rms(samples, base, frame)
      recent[recentNext] = rms
      recentNext = (recentNext + 1) % recent.size
      recentCount = min(recentCount + 1, recent.size)
      scanned += frame
      var floor = Double.POSITIVE_INFINITY
      for (i in 0 until recentCount) floor = min(floor, recent[i])
      if (rms >= max(ReciteModel.SILENCE_RMS, ReciteModel.VOICE_RATIO * floor)) lastVoiceEnd = scanned
    }
  }

  fun shouldRun(): Boolean {
    val run = lastRunEnd
    if (scanned < ReciteModel.VOICE_WARMUP_SAMPLES || run == null) return true
    val voice = lastVoiceEnd ?: return false
    return voice + ReciteModel.SETTLE_SAMPLES > run
  }

  fun ran(end: Long) {
    lastRunEnd = end
  }
}

fun rms(samples: FloatArray, offset: Int, count: Int): Double {
  var sum = 0.0
  for (i in offset until offset + count) {
    val v = samples[i].toDouble()
    sum += v * v
  }
  return sqrt(sum / count)
}
