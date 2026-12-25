package com.jariya.recite

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Whisper 80-bin log-mel, the same numbers as ios/Core/LogMel.swift and tools/recite/pipeline.py log_mel.
 *
 * iPhone takes 400 products per DFT bin with vector instructions. Kotlin has none, so the frame is folded twice
 * first (cosine and sine repeat, up to a sign, at n + 200 and at 200 - n), which leaves 100 products per bin.
 */
class LogMel(private val filters: FloatArray) {
  class Mel(val values: FloatArray, val frames: Int)

  private val spanStart = IntArray(BINS)
  private val spanEnd = IntArray(BINS)
  private val window = FloatArray(N_FFT) { (0.5 - 0.5 * cos(2 * PI * it / N_FFT)).toFloat() }
  private val cosTable = FloatArray(FREQS * QUARTER)
  private val sinTable = FloatArray(FREQS * QUARTER)

  init {
    require(filters.size == BINS * FREQS) { "mel filters must be $BINS x $FREQS" }
    for (m in 0 until BINS) {
      val row = m * FREQS
      val lo = (0 until FREQS).firstOrNull { filters[row + it] != 0f } ?: continue
      spanStart[m] = lo
      spanEnd[m] = (0 until FREQS).last { filters[row + it] != 0f } + 1
    }
    for (k in 0 until FREQS) {
      for (i in 0 until QUARTER) {
        val angle = 2 * PI * (k * i % N_FFT) / N_FFT
        cosTable[k * QUARTER + i] = cos(angle).toFloat()
        sinTable[k * QUARTER + i] = sin(angle).toFloat()
      }
    }
  }

  /** Log-mel of already padded 16 kHz samples: row-major [bins][frames], frames even and at most 3000. */
  fun compute(samples: FloatArray): Mel {
    val count = samples.size
    val half = N_FFT / 2
    require(count > half) { "need more than $half samples" }

    // Centre the frames: reflect-pad half a frame each side, without repeating the edge sample.
    val padded = FloatArray(count + N_FFT)
    for (i in 0 until half) {
      padded[i] = samples[half - i]
      padded[half + count + i] = samples[count - 2 - i]
    }
    samples.copyInto(padded, half)

    // faster-whisper drops the last STFT frame; the maximum for the floor is taken over all the others.
    val stftFrames = count / HOP
    val logSpec = FloatArray(stftFrames * BINS)
    val power = FloatArray(FREQS)
    val x = FloatArray(N_FFT)
    // [even k, odd k] x [cosine side, sine side], each QUARTER long, and the middle sample on its own.
    val evenCos = FloatArray(QUARTER)
    val evenSin = FloatArray(QUARTER)
    val oddCos = FloatArray(QUARTER)
    val oddSin = FloatArray(QUARTER)
    var maxLog = Float.NEGATIVE_INFINITY

    for (t in 0 until stftFrames) {
      val start = t * HOP
      for (i in 0 until N_FFT) x[i] = padded[start + i] * window[i]
      evenCos[0] = x[0] + x[HALF]
      oddCos[0] = x[0] - x[HALF]
      for (i in 1 until QUARTER) {
        val j = HALF - i
        val evenI = x[i] + x[i + HALF]
        val evenJ = x[j] + x[j + HALF]
        val oddI = x[i] - x[i + HALF]
        val oddJ = x[j] - x[j + HALF]
        evenCos[i] = evenI + evenJ
        evenSin[i] = evenI - evenJ
        oddCos[i] = oddI - oddJ
        oddSin[i] = oddI + oddJ
      }
      val evenMiddle = x[QUARTER] + x[QUARTER + HALF]
      val oddMiddle = x[QUARTER] - x[QUARTER + HALF]

      for (k in 0 until FREQS) {
        val even = k and 1 == 0
        val a = if (even) evenCos else oddCos
        val b = if (even) evenSin else oddSin
        val row = k * QUARTER
        // The middle sample sits at angle k * 90 degrees: all cosine when k is even, all sine when it is odd.
        val sign = if (k and 2 == 0) 1f else -1f
        var re = if (even) sign * evenMiddle else 0f
        var im = if (even) 0f else sign * oddMiddle
        for (i in 0 until QUARTER) {
          re += a[i] * cosTable[row + i]
          im += b[i] * sinTable[row + i]
        }
        power[k] = re * re + im * im
      }

      for (m in 0 until BINS) {
        var sum = 0f
        val row = m * FREQS
        for (k in spanStart[m] until spanEnd[m]) sum += filters[row + k] * power[k]
        val value = log10(max(sum, 1e-10f))
        logSpec[t * BINS + m] = value
        maxLog = max(maxLog, value)
      }
    }

    val frames = min(MAX_FRAMES, stftFrames / 2 * 2)
    val floor = maxLog - 8f
    val values = FloatArray(BINS * frames)
    for (m in 0 until BINS) {
      for (t in 0 until frames) values[m * frames + t] = (max(logSpec[t * BINS + m], floor) + 4f) / 4f
    }
    return Mel(values, frames)
  }

  companion object {
    const val BINS = 80
    const val N_FFT = 400
    const val FREQS = N_FFT / 2 + 1
    private const val HOP = 160
    private const val MAX_FRAMES = 3000
    private const val HALF = N_FFT / 2
    private const val QUARTER = N_FFT / 4
  }
}
