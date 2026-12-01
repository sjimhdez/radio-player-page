import { calculateAmplitude } from 'src/core/visualizers/amplitude'
import { createFrameStep, stepsOf } from 'src/core/visualizers/frame-time'
import type { CreateVisualizer } from 'src/core/visualizers/types'

const CONFIG = {
  /** Width of each bar, in CSS pixels */
  BAR_WIDTH: 8,
  /** Space between two bars, in CSS pixels */
  BAR_GAP: 12,
  /** Radius of the corners of each bar, in CSS pixels */
  BAR_RADIUS: 4,
  /** Fill of every bar, a faint white so the border marks the shape */
  BAR_COLOR: 'rgba(255, 255, 255, 0.1)',
  /** Width of the border of each bar, in CSS pixels */
  BORDER_WIDTH: 1,
  /** Color of the border of each bar, a translucent white */
  BORDER_COLOR: 'rgba(255, 255, 255, 0.3)',
  /** Share of the way from the previous step to the new amplitude (0–1) */
  SMOOTHING_FACTOR: 0.3,
} as const

/**
 * Pixels from one bar to the next. The bars move 1 px to the left per step of
 * 1/60 s, so a bar is born every PITCH steps.
 */
const PITCH = CONFIG.BAR_WIDTH + CONFIG.BAR_GAP

/** Drawing state of an instance, reset when the canvas or the data change size */
interface AmplitudeBarsState {
  canvasWidth: number
  canvasHeight: number
  /** Values per frame of the time domain data */
  dataPoints: number
  /** Average amplitude (0–255) of each whole bar, oldest first */
  bars: number[]
  /** Most whole bars kept: those that still show on the canvas */
  maxBars: number
  /** Sum of the smoothed amplitudes of the steps of the bar coming in */
  enteringSum: number
  /** Steps of the bar coming in, and the pixels it has come in (0 to PITCH − 1) */
  enteringSteps: number
  /** Smoothed amplitude of the latest step */
  lastSmoothed: number
}

/** A fresh state: no bars, silence before them */
function initializeState(width: number, height: number, dataPoints: number): AmplitudeBarsState {
  return {
    canvasWidth: width,
    canvasHeight: height,
    dataPoints,
    bars: [],
    maxBars: Math.ceil(width / PITCH),
    enteringSum: 0,
    enteringSteps: 0,
    lastSmoothed: 0,
  }
}

/**
 * One step of 1/60 s: smooths the new amplitude against the previous step, adds
 * it to the bar coming in and, after PITCH steps, keeps that bar with the mean of
 * its steps and drops the oldest one if it no longer shows.
 */
function advance(state: AmplitudeBarsState, timeData: Uint8Array): void {
  const amplitude = calculateAmplitude(timeData)
  state.lastSmoothed += (amplitude - state.lastSmoothed) * CONFIG.SMOOTHING_FACTOR
  state.enteringSum += state.lastSmoothed
  state.enteringSteps++

  if (state.enteringSteps >= PITCH) {
    state.bars.push(state.enteringSum / state.enteringSteps)
    state.enteringSum = 0
    state.enteringSteps = 0
    if (state.bars.length > state.maxBars) {
      state.bars.shift()
    }
  }
}

/** Adds a rounded bar centered vertically, as tall as the canvas at amplitude 255 */
function addBar(ctx: CanvasRenderingContext2D, amplitude: number, x: number, height: number) {
  const barHeight = (amplitude / 255) * height
  if (barHeight <= 0) {
    return
  }
  ctx.roundRect(x, (height - barHeight) / 2, CONFIG.BAR_WIDTH, barHeight, CONFIG.BAR_RADIUS)
}

/**
 * Amplitude bars: the average amplitude over time as rounded, outlined bars
 * with a gap between them, symmetric about the middle, that scroll to the left
 * with the newest on the right. The instance keeps the bars.
 */
export const createAmplitudeBarsVisualizer: CreateVisualizer = () => {
  let state: AmplitudeBarsState | undefined
  const step = createFrameStep()
  const steps = stepsOf()

  return {
    draw(ctx, dataArray, { width, height, time }) {
      // One step of the bars per 1/60 s since the previous frame (K119)
      const count = steps(step(time))
      const dataPoints = dataArray.length

      if (
        !state ||
        state.canvasWidth !== width ||
        state.canvasHeight !== height ||
        state.dataPoints !== dataPoints
      ) {
        state = initializeState(width, height, dataPoints)
      }

      for (let i = 0; i < count; i++) {
        advance(state, dataArray)
      }

      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = CONFIG.BAR_COLOR
      ctx.beginPath()

      // Anchored to the right edge in whole pixels, so the bars do not shimmer
      // as they scroll
      const enteringX = Math.floor(width) - state.enteringSteps
      const { bars } = state
      for (let i = 0; i < bars.length; i++) {
        addBar(ctx, bars[i], enteringX - (bars.length - i) * PITCH, height)
      }
      if (state.enteringSteps > 0) {
        addBar(ctx, state.enteringSum / state.enteringSteps, enteringX, height)
      }

      ctx.fill()
      ctx.strokeStyle = CONFIG.BORDER_COLOR
      ctx.lineWidth = CONFIG.BORDER_WIDTH
      ctx.stroke()
    },
  }
}
