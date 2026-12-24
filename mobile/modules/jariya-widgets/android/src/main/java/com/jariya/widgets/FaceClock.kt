package com.jariya.widgets

/** Which face holds at a moment, from the moments they start (epoch ms, in order). */
object FaceClock {
  fun current(starts: List<Long>, now: Long): Int = starts.indexOfLast { it <= now }.coerceAtLeast(0)

  /** When the next face takes over; null when the last one is already showing. */
  fun next(starts: List<Long>, now: Long): Long? = starts.firstOrNull { it > now }
}
