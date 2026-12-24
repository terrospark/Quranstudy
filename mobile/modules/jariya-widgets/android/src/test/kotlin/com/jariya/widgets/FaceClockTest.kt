package com.jariya.widgets

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FaceClockTest {
  private val starts = listOf(0L, 100L, 200L)

  @Test
  fun `the last face whose moment has passed holds`() {
    assertEquals(0, FaceClock.current(starts, 99))
    assertEquals(1, FaceClock.current(starts, 100))
    assertEquals(2, FaceClock.current(starts, 9_999))
  }

  @Test
  fun `a clock set back before every face shows the first`() {
    assertEquals(0, FaceClock.current(listOf(50L, 100L), 10))
  }

  @Test
  fun `the next change is the first later face, and none after the last`() {
    assertEquals(200L, FaceClock.next(starts, 100))
    assertNull(FaceClock.next(starts, 200))
  }
}
