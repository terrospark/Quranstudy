package com.jariya.recite

import kotlin.math.max
import kotlin.math.min

/** The last 4 s of 16 kHz audio, in memory only, and the count of samples since listening started (the event clock). */
class SampleRing {
  private val samples = FloatArray(CAPACITY)
  private var total = 0L
  private var lastAppend = 0L
  private var origin = 0L // System.nanoTime when the first kept sample was captured: time 0 of the event clock
  private var session: Int? = null // the generation allowed to append; null while not listening

  /** [lastAppend]: System.nanoTime of the newest audio, or null before any. */
  class Status(val total: Long, val lastAppend: Long?)

  /** Wipes the audio and admits appends from [session] only (null: from nobody). */
  @Synchronized
  fun reset(session: Int?) {
    samples.fill(0f)
    total = 0
    lastAppend = 0
    origin = 0
    this.session = session
  }

  /**
   * Ignored unless [session] is the admitted one: checked under the same lock as [reset], so a late buffer can never
   * put audio back after a stop. With [muted], silence is kept in place of the audio and the clock still moves on.
   */
  @Synchronized
  fun append(source: FloatArray, count: Int, capturedNs: Long, nowNs: Long, session: Int, muted: Boolean = false) {
    if (count <= 0 || this.session != session) return
    if (total == 0L) origin = capturedNs
    val skip = max(0, count - CAPACITY) // only the newest CAPACITY samples can be kept
    var write = ((total + skip) % CAPACITY).toInt()
    var read = skip
    while (read < count) {
      val n = min(count - read, CAPACITY - write)
      if (muted) samples.fill(0f, write, write + n) else source.copyInto(samples, write, read, read + n)
      write = (write + n) % CAPACITY
      read += n
    }
    total += count
    lastAppend = nowNs
  }

  @Synchronized
  fun status() = Status(total, if (total == 0L) null else lastAppend)

  @Synchronized
  fun originNs(): Long = origin

  /** Copies the [count] samples from absolute sample [start] into [dest] at [offset]; false if they are not all held. */
  @Synchronized
  fun copy(start: Long, count: Int, dest: FloatArray, offset: Int): Boolean {
    if (start < 0 || count < 0 || start + count > total || total - start > CAPACITY) return false
    var read = (start % CAPACITY).toInt()
    var written = 0
    while (written < count) {
      val n = min(count - written, CAPACITY - read)
      samples.copyInto(dest, offset + written, read, read + n)
      read = (read + n) % CAPACITY
      written += n
    }
    return true
  }

  companion object {
    const val CAPACITY = 4 * ReciteModel.SAMPLE_RATE
  }
}
