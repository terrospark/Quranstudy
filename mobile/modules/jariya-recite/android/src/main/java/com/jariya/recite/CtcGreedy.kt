package com.jariya.recite

import java.nio.FloatBuffer
import kotlin.math.exp

/** [p]: exp(logprob) at the first frame of the symbol's run. [ms]: that frame's centre, from the unpadded window's start. */
data class CtcSymbol(val symbol: String, val p: Float, val ms: Double)

private const val BLANK = 0
private const val FRAME_MS = 20.0
private const val LEAD_MS = 400.0

/**
 * CTC best path, the same as ios/Core/CtcGreedy.swift: the first maximum per frame, repeats collapsed, blanks
 * dropped. [logprobs] is row-major [frames][classes]; class 0 is the blank and class i is symbols[i - 1].
 */
fun ctcGreedy(logprobs: FloatBuffer, frames: Int, classes: Int, symbols: List<String>): List<CtcSymbol> {
  require(classes == symbols.size + 1 && logprobs.limit() >= frames * classes) { "logprobs shape mismatch" }
  val out = ArrayList<CtcSymbol>()
  var prev = BLANK
  for (t in 0 until frames) {
    val row = t * classes
    var best = 0
    for (i in 1 until classes) if (logprobs.get(row + i) > logprobs.get(row + best)) best = i
    if (best != prev && best != BLANK) {
      out.add(CtcSymbol(symbols[best - 1], exp(logprobs.get(row + best)), (t + 0.5) * FRAME_MS - LEAD_MS))
    }
    prev = best
  }
  return out
}
