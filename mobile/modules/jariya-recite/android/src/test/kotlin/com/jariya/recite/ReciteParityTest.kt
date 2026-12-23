package com.jariya.recite

import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The Kotlin port against the same reference files as the iPhone's (tests/parity/README.md), and the real model. */
class ReciteParityTest {
  private val resources: Resources = { path -> File("../ios/Resources", path).inputStream() }

  private fun fixture(name: String): ByteBuffer =
    ByteBuffer.wrap(File("../tests/parity", name).readBytes()).order(ByteOrder.LITTLE_ENDIAN)

  private fun floats(from: ByteBuffer): FloatArray = from.slice().order(ByteOrder.LITTLE_ENDIAN).asFloatBuffer().let { b ->
    FloatArray(b.remaining()).also { b.get(it) }
  }

  private val symbols = JSONArray(File("../ios/Resources/phonemes.json").readText()).let { a -> List(a.length()) { a.getString(it) } }

  private fun expected(): List<CtcSymbol> {
    val list = JSONObject(File("../tests/parity/ctc_out.json").readText()).getJSONArray("symbols")
    return List(list.length()) {
      val o = list.getJSONObject(it)
      CtcSymbol(o.getString("s"), o.getDouble("p").toFloat(), o.getDouble("ms"))
    }
  }

  @Test
  fun `the log-mel matches the reference`() {
    val out = fixture("mel_out.f32")
    val frames = out.int
    val want = floats(out)
    val got = LogMel(floats(fixture("../../ios/Resources/mel_filters.f32"))).compute(floats(fixture("mel_in.f32")))
    assertEquals(frames, got.frames)
    assertEquals(want.size, got.values.size)
    val worst = want.indices.maxOf { abs(want[it] - got.values[it]) }
    println("mel: worst difference $worst")
    assertTrue("worst difference $worst", worst <= 1e-4f)
  }

  @Test
  fun `the decoder matches the reference`() {
    val input = fixture("ctc_in.f32")
    val frames = input.int
    val got = ctcGreedy(FloatBuffer.wrap(floats(input)), frames, symbols.size + 1, symbols)
    val want = expected()
    assertEquals(want.map { it.symbol }, got.map { it.symbol })
    for (i in want.indices) {
      assertEquals(want[i].p, got[i].p, 1e-5f)
      assertEquals(want[i].ms, got[i].ms, 0.5)
    }
  }

  @Test
  fun `the model loads, and hears no recitation in tones and noise`() {
    ReciteModel(resources).use { model ->
      val padded = floats(fixture("mel_in.f32"))
      val got = model.decode(padded)
      assertEquals(emptyList<String>(), got.map { it.symbol })
      val window = FloatArray(ReciteModel.WINDOW_SAMPLES + 2 * ReciteModel.LEAD)
      padded.copyInto(window, ReciteModel.LEAD, ReciteModel.LEAD, ReciteModel.LEAD + ReciteModel.WINDOW_SAMPLES)
      val times = List(10) {
        val t = System.nanoTime()
        model.decode(window)
        (System.nanoTime() - t) / 1e6
      }.sorted()
      println("decode of one 2.5 s window: median ${times[5]} ms, slowest ${times[9]} ms")
    }
  }

  @Test
  fun `every reference file opens`() {
    for (chapter in 0..114) assertTrue("chapter $chapter", JSONObject(readReference(resources, chapter)).length() > 0)
  }

  @Test
  fun `the ring keeps the newest audio and refuses other sessions`() {
    val ring = SampleRing()
    val chunk = FloatArray(320)
    ring.append(chunk, 320, 0, 0, session = 1)
    assertEquals(0L, ring.status().total)
    assertNull(ring.status().lastAppend)

    ring.reset(1)
    val chunks = 300 // 6 s, past the ring's 4 s
    for (c in 0 until chunks) {
      for (i in chunk.indices) chunk[i] = (c * 320 + i).toFloat()
      ring.append(chunk, 320, 100L + c, 200L + c, session = 1)
    }
    val total = chunks * 320L
    assertEquals(total, ring.status().total)
    assertEquals(100L, ring.originNs())
    val out = FloatArray(10 + 40000)
    assertTrue(ring.copy(total - 40000, 40000, out, 10))
    for (i in 0 until 40000) assertEquals((total - 40000 + i).toFloat(), out[10 + i], 0f)
    assertFalse(ring.copy(0, 320, out, 0))

    ring.append(chunk, 320, 0, 0, session = 1, muted = true)
    assertEquals(total + 320, ring.status().total)
    assertTrue(ring.copy(total, 320, out, 0))
    assertTrue(out.take(320).all { it == 0f })

    ring.append(chunk, 320, 0, 0, session = 2)
    assertEquals(total + 320, ring.status().total)
    ring.reset(null)
    ring.append(chunk, 320, 0, 0, session = 1)
    assertEquals(0L, ring.status().total)
  }

  @Test
  fun `the voice gate skips the model once speech has settled`() {
    val gate = VoiceGate()
    // 2 s of near silence, 1 s of tone, 2 s of near silence.
    val audio = FloatArray(80000) { i ->
      val loud = if (i in 32000 until 48000) 0.2f else 0.001f
      loud * sin(2 * PI * 220 * i / 16000).toFloat()
    }
    val ran = mutableListOf<Long>()
    for (end in 4000L..80000L step 4000L) {
      gate.scan(audio, 0, 0, end)
      if (end >= 16000 && gate.shouldRun()) {
        gate.ran(end)
        ran += end
      }
    }
    assertEquals(48000L, gate.lastVoiceEnd)
    // The first full second, then every hop from the voice until one window has ended 600 ms after it.
    assertEquals(listOf(16000L, 36000L, 40000L, 44000L, 48000L, 52000L, 56000L, 60000L), ran)
  }
}
