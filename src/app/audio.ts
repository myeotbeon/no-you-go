/** Whoever touches this wants to hear it, even if their telephone is not supposed to ring. */
export function openAudio(): AudioContext {
  const { audioSession } = navigator as { audioSession?: { type: string } }
  if (audioSession) audioSession.type = 'playback'
  return new AudioContext({ latencyHint: 'interactive' })
}
