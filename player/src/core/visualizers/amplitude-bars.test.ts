import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAmplitudeBarsVisualizer } from 'src/core/visualizers/amplitude-bars'
import {
  DATA_LENGTH,
  drawFrames,
  FRAME_120_FPS,
  FRAME_60_FPS,
  noise,
  repeat,
  silence,
  sine,
} from 'src/test/visualizer-harness'

const DESKTOP = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }

interface Bar {
  x: number
  y: number
  width: number
  height: number
  radius: number
}

/** Lines of the last frame of a log */
function lastFrame(log: string[]): string[] {
  const start = log.map((line) => line.startsWith('frame ')).lastIndexOf(true)
  return log.slice(start + 1)
}

/** The bars (the roundRect calls) of the last frame of a log, from left to right */
function bars(log: string[]): Bar[] {
  return lastFrame(log)
    .filter((line) => line.startsWith('roundRect('))
    .map((line) => {
      const [x, y, width, height, radius] = line
        .slice('roundRect('.length, -1)
        .split(', ')
        .map(Number)
      return { x, y, width, height, radius }
    })
}

/** Time domain data whose average amplitude is `amplitude` (0–255) */
function level(amplitude: number): Uint8Array {
  return new Uint8Array(DATA_LENGTH).fill(128 - Math.round((amplitude / 255) * 128))
}

/** Smoothed values of `steps` steps at a constant amplitude, starting from silence */
function smoothedSteps(amplitude: number, steps: number): number[] {
  return Array.from({ length: steps }, (_, k) => amplitude * (1 - 0.7 ** (k + 1)))
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('createAmplitudeBarsVisualizer', () => {
  it.each([
    ['desktop', DESKTOP],
    ['phone', PHONE],
  ])('draws the bars of silence, a sine and noise (%s)', (_name, size) => {
    const { log } = drawFrames(
      createAmplitudeBarsVisualizer,
      [silence('time'), sine(2, 60), noise(1), ...repeat(sine(2, 60), 22)],
      size,
    )
    expect(log).toMatchSnapshot()
  })

  it('draws no bar for silence', () => {
    const { log } = drawFrames(createAmplitudeBarsVisualizer, repeat(silence('time'), 30), PHONE)
    expect(log.some((line) => line.startsWith('roundRect('))).toBe(false)
  })

  it('draws 8 px bars, 12 px apart, rounded and centered on the middle', () => {
    const { log } = drawFrames(createAmplitudeBarsVisualizer, repeat(sine(1, 64), 30), PHONE)
    const all = bars(log)
    // 30 steps: a whole bar (20 steps) and 10 px of the one coming in
    expect(all.map((bar) => bar.x)).toEqual([360, 380])
    for (const bar of all) {
      expect(bar.width).toBe(8)
      expect(bar.radius).toBe(4)
      expect(bar.y + bar.height / 2).toBeCloseTo(422, 1)
    }
  })

  it('fills and outlines them in one path', () => {
    const { log } = drawFrames(createAmplitudeBarsVisualizer, repeat(sine(1, 64), 20), PHONE)
    const frame = lastFrame(log)
    expect(frame.filter((line) => line === 'beginPath()')).toHaveLength(1)
    expect(frame.filter((line) => line === 'fill()')).toHaveLength(1)
    const lastBar = frame.map((line) => line.startsWith('roundRect(')).lastIndexOf(true)
    expect(frame.indexOf('fill()')).toBeGreaterThan(lastBar)
    expect(frame.filter((line) => line === 'stroke()')).toHaveLength(1)
    expect(frame.indexOf('stroke()')).toBeGreaterThan(frame.indexOf('fill()'))
  })

  it('fills the bars with a faint white and outlines them with a 1 px translucent white', () => {
    const { log } = drawFrames(createAmplitudeBarsVisualizer, repeat(sine(1, 64), 20), PHONE)
    const frame = lastFrame(log)
    expect(frame).toContain('fillStyle = rgba(255, 255, 255, 0.1)')
    expect(frame).toContain('strokeStyle = rgba(255, 255, 255, 0.3)')
    expect(frame).toContain('lineWidth = 1')
  })

  it('makes a bar as tall as the canvas at amplitude 255, and proportional below', () => {
    const height = (amplitude: number) => {
      const { log } = drawFrames(createAmplitudeBarsVisualizer, repeat(level(amplitude), 70), PHONE)
      // The newest bar: the oldest still rises from silence
      return bars(log)[bars(log).length - 1].height
    }
    expect(height(255)).toBeCloseTo(844, 0)
    expect(height(128) / height(64)).toBeCloseTo(2, 1)
  })

  it('makes a bar the mean of the smoothed amplitude of its 20 steps', () => {
    const { log } = drawFrames(createAmplitudeBarsVisualizer, repeat(level(255), 20), PHONE)
    const [bar] = bars(log)
    expect(bar.x).toBe(370)
    expect(bar.height).toBeCloseTo((mean(smoothedSteps(255, 20)) / 255) * 844, 0)
  })

  it('updates the bar coming in on the right while it comes in', () => {
    const after = (frames: number) =>
      bars(drawFrames(createAmplitudeBarsVisualizer, repeat(level(255), frames), PHONE).log).pop()
    const three = after(3)
    const four = after(4)
    expect(three?.x).toBe(387)
    expect(four?.x).toBe(386)
    expect(three?.height).toBeCloseTo((mean(smoothedSteps(255, 3)) / 255) * 844, 0)
    expect(four?.height).toBeGreaterThan(three?.height ?? Infinity)
  })

  it('discards the bars that leave on the left', () => {
    const { log } = drawFrames(createAmplitudeBarsVisualizer, repeat(noise(5), 1000), PHONE)
    const all = bars(log)
    // The whole bars that fit, and the one coming in
    expect(all.length).toBeLessThanOrEqual(Math.ceil(390 / 20) + 1)
    // At most the leftmost one out of sight
    expect(all[1].x + 8).toBeGreaterThan(0)
    expect(all[all.length - 1].x).toBeLessThan(390)
  })

  it('starts over when the size or the number of values changes', () => {
    const desktop = drawFrames(createAmplitudeBarsVisualizer, repeat(sine(2, 100), 20), DESKTOP)
    const phone = drawFrames(createAmplitudeBarsVisualizer, [silence('time')], PHONE, {
      start: desktop.next,
      surface: desktop,
    })
    expect(bars(phone.log)).toEqual([])
    const loud = drawFrames(createAmplitudeBarsVisualizer, repeat(sine(2, 100), 20), PHONE, {
      start: phone.next,
      surface: phone,
    })
    const shorter = drawFrames(
      createAmplitudeBarsVisualizer,
      [new Uint8Array(64).fill(128)],
      PHONE,
      { start: loud.next, surface: loud },
    )
    expect(bars(shorter.log)).toEqual([])
  })

  // The size of the canvas belongs to useAudioVisualizer (K116).
  it('never sets the canvas size', () => {
    const { canvas } = drawFrames(createAmplitudeBarsVisualizer, repeat(noise(3), 20), PHONE)
    expect(canvas.sizeAssignments).toBe(0)
  })

  // It scrolls 1 px per 1/60 s, so in the same time it moves as far at 120 fps
  // as at 60 fps (K119).
  it('scrolls by time: the same distance at 120 fps as at 60 fps', () => {
    const leftmost = (frameMs: number) => {
      const loudFor = Math.round((20 * FRAME_60_FPS) / frameMs)
      const quietFor = Math.round(200 / frameMs)
      const frames = [...repeat(level(200), loudFor), ...repeat(silence('time'), quietFor)]
      const { log } = drawFrames(createAmplitudeBarsVisualizer, frames, PHONE, { frameMs })
      return bars(log)[0].x
    }
    // 32 steps: a whole loud bar and 12 px of the next one
    expect(leftmost(FRAME_60_FPS)).toBe(390 - 12 - 20)
    expect(leftmost(FRAME_120_FPS)).toBe(390 - 12 - 20)
  })

  it('keeps the bars on whole pixels with a fractional width', () => {
    const { log } = drawFrames(createAmplitudeBarsVisualizer, repeat(sine(1, 64), 30), {
      width: 390.5,
      height: 844,
    })
    expect(bars(log).map((bar) => bar.x)).toEqual([360, 380])
  })
})
