package com.jariya.quranlock

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// Values mirror android.media.AudioManager; the helper takes them as arguments
// so it stays pure and JVM-testable.
class CallStateTest {
  private val normal = 0
  private val ringtone = 1
  private val inCall = 2
  private val inCommunication = 3
  private val callModes = setOf(ringtone, inCall, inCommunication)

  @Test fun ringingIsACall() = assertTrue(CallState.isCallAudioMode(ringtone, callModes))
  @Test fun inCallIsACall() = assertTrue(CallState.isCallAudioMode(inCall, callModes))
  @Test fun voipIsACall() = assertTrue(CallState.isCallAudioMode(inCommunication, callModes))
  @Test fun normalIsNotACall() = assertFalse(CallState.isCallAudioMode(normal, callModes))
  @Test fun unknownModeIsNotACall() = assertFalse(CallState.isCallAudioMode(-2, callModes))
}
