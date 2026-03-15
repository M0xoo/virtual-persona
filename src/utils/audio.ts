export function pcm16Base64ToAudioBuffer(
  audioContext: AudioContext,
  base64Audio: string,
  sampleRate: number,
): AudioBuffer {
  const binaryString = atob(base64Audio)
  const sampleCount = Math.floor(binaryString.length / 2)
  const channelData = new Float32Array(sampleCount)

  for (let i = 0; i < sampleCount; i += 1) {
    const lo = binaryString.charCodeAt(i * 2)
    const hi = binaryString.charCodeAt(i * 2 + 1)
    let value = (hi << 8) | lo
    if (value >= 0x8000) {
      value -= 0x10000
    }
    channelData[i] = value / 0x8000
  }

  const buffer = audioContext.createBuffer(1, sampleCount, sampleRate)
  buffer.getChannelData(0).set(channelData)
  return buffer
}
