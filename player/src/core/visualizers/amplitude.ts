/**
 * Average amplitude of a frame of time domain data, in 0–255: the mean distance
 * from 128 (no signal) scaled from its maximum, 128.
 */
export function calculateAmplitude(timeData: Uint8Array): number {
  let sum = 0

  for (let i = 0; i < timeData.length; i++) {
    const deviation = Math.abs(timeData[i] - 128)
    sum += deviation
  }

  const averageDeviation = sum / timeData.length
  return Math.min(255, (averageDeviation / 128) * 255)
}
