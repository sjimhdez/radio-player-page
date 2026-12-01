import { describe, expect, it } from 'vitest'
import { calculateAmplitude } from 'src/core/visualizers/amplitude'
import { DATA_LENGTH, silence, sine } from 'src/test/visualizer-harness'

describe('calculateAmplitude', () => {
  it('gives 0 for silence', () => {
    expect(calculateAmplitude(silence('time'))).toBe(0)
  })

  it('gives 255 when every value is at the edge of the range', () => {
    const edges = Uint8Array.from({ length: DATA_LENGTH }, (_, i) => (i % 2 ? 0 : 255))
    // 0 is 128 away from the middle and 255 only 127: the mean is just under 255
    expect(calculateAmplitude(edges)).toBeCloseTo(254, 0)
    expect(calculateAmplitude(new Uint8Array(DATA_LENGTH))).toBe(255)
  })

  it('scales the mean distance from 128 to 0–255', () => {
    // The mean of |sin| over whole periods is 2/π
    expect(calculateAmplitude(sine(2, 64))).toBeCloseTo((64 * (2 / Math.PI) * 255) / 128, 0)
  })
})
