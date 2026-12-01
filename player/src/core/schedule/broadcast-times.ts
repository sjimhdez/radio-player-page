/**
 * The broadcast times of a program grouped by days, for the "Radio Shows" modal.
 * Mirrors Schedule\Broadcast_Times in PHP; both pass the vectors of
 * tests/fixtures/broadcast-times-vectors.json.
 *
 * @since 3.7.0
 */

import type { ScheduleDayKey } from 'src/types/global'
import type { ProgramSlotDisplay } from 'src/core/schedule/program-schedule'
import { at, contains, fromSlot, minutesUntilStart, WEEK } from 'src/core/schedule/week-interval'

/** A slot of a program to group */
export interface BroadcastSlot {
  day: ScheduleDayKey
  start: string
  end: string
  isLive: boolean
}

/** The days that share a start and an end, Monday to Sunday */
export interface BroadcastGroup {
  days: ScheduleDayKey[]
  start: string
  end: string
  isLive: boolean
}

/** Schedule day keys from Monday, the order of the days of a group */
const DAY_KEYS: readonly ScheduleDayKey[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
]

/** "HH:MM" as minutes since midnight */
function parseToMinutes(time: string): number {
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}

/** The shortest run of consecutive days written as a range */
const MIN_RANGE_DAYS = 3

/**
 * The slots of one program grouped by start and end: the days of each group
 * Monday to Sunday, the groups sorted by first day and then by start. A group is
 * live when any of its slots is.
 */
export function groupBroadcastTimes(slots: BroadcastSlot[]): BroadcastGroup[] {
  const byTimes = new Map<string, BroadcastGroup>()

  for (const slot of slots) {
    const key = `${slot.start}-${slot.end}`
    const group = byTimes.get(key)
    if (group === undefined) {
      byTimes.set(key, { days: [slot.day], start: slot.start, end: slot.end, isLive: slot.isLive })
      continue
    }
    // A slot stored twice on the same day still shows the day once.
    if (!group.days.includes(slot.day)) group.days.push(slot.day)
    group.isLive = group.isLive || slot.isLive
  }

  const groups = [...byTimes.values()]
  for (const group of groups) {
    group.days.sort((a, b) => DAY_KEYS.indexOf(a) - DAY_KEYS.indexOf(b))
  }

  return groups.sort(
    (a, b) =>
      DAY_KEYS.indexOf(a.days[0]) - DAY_KEYS.indexOf(b.days[0]) ||
      parseToMinutes(a.start) - parseToMinutes(b.start),
  )
}

/** The translated templates that join the days of a group */
export interface DaySeparators {
  /** A run of days from its first and last day, "first to last" in English */
  range: (first: string, last: string) => string
  /** The days so far and the next day or run, "list, day" in English */
  list: (list: string, day: string) => string
  /** The days so far and the last day or run, "list and day" in English */
  last: (list: string, day: string) => string
}

/** The English separators, the same as the defaults of Broadcast_Times::format_days() */
const DEFAULT_SEPARATORS: DaySeparators = {
  range: (first, last) => `${first} to ${last}`,
  list: (list, day) => `${list}, ${day}`,
  last: (list, day) => `${list} and ${day}`,
}

/**
 * The days of a group as text, with the translated day names: each run of 3 or
 * more consecutive days as a range, shorter runs day by day, all in a list
 * with its own separator before the last part.
 * Sunday and Monday are not consecutive.
 */
export function formatDays(
  days: ScheduleDayKey[],
  labels: Record<ScheduleDayKey, string>,
  separators: DaySeparators = DEFAULT_SEPARATORS,
): string {
  const indexes = days.map((day) => DAY_KEYS.indexOf(day)).sort((a, b) => a - b)
  const runs: number[][] = []

  for (const index of indexes) {
    const run = runs[runs.length - 1]
    if (run !== undefined && run[run.length - 1] === index - 1) {
      run.push(index)
    } else {
      runs.push([index])
    }
  }

  const parts = runs.flatMap((run) =>
    run.length >= MIN_RANGE_DAYS
      ? [separators.range(labels[DAY_KEYS[run[0]]], labels[DAY_KEYS[run[run.length - 1]]])]
      : run.map((index) => labels[DAY_KEYS[index]]),
  )

  return parts.length === 0
    ? ''
    : parts.reduce((list, day, index) =>
        index === parts.length - 1 ? separators.last(list, day) : separators.list(list, day),
      )
}

/** The day and start of the next broadcast of a program */
export interface NextBroadcast {
  day: ScheduleDayKey
  start: string
}

/**
 * The next broadcast of a program: "onAir" while one of its slots is on air, a
 * slot of yesterday crossing midnight too (ADR 0044); otherwise the slot that
 * starts soonest, over a repeating week, or null without slots.
 *
 * @param dayOfWeek - Current day in the station's timezone (0=Sunday)
 * @param currentTime - Current time as minutes since midnight
 */
export function findNextBroadcast(
  slots: Pick<BroadcastSlot, 'day' | 'start' | 'end'>[],
  dayOfWeek: number,
  currentTime: number,
): NextBroadcast | 'onAir' | null {
  const minute = at(dayOfWeek, currentTime)
  let next: NextBroadcast | null = null
  let nextMinutes = WEEK

  for (const slot of slots) {
    const interval = fromSlot(slot.day, slot.start, slot.end)
    if (interval === null) continue
    if (contains(interval, minute)) return 'onAir'
    const minutesUntil = minutesUntilStart(interval, minute)
    if (minutesUntil < nextMinutes) {
      next = { day: slot.day, start: slot.start }
      nextMinutes = minutesUntil
    }
  }

  return next
}

/**
 * The slots of a program as getAllProgramsWithSlots() gives them, ready to group:
 * the day as its key, start and end from the time range, and whether each one is
 * on air, a slot of yesterday crossing midnight too (ADR 0044).
 *
 * @param dayOfWeek - Current day in the station's timezone (0=Sunday)
 * @param currentTime - Current time as minutes since midnight
 */
export function toBroadcastSlots(
  slots: ProgramSlotDisplay[],
  dayOfWeek: number,
  currentTime: number,
): BroadcastSlot[] {
  const minute = at(dayOfWeek, currentTime)

  return slots.map((slot) => {
    // DAY_KEYS starts on Monday; dayOfWeek, on Sunday.
    const day = DAY_KEYS[(slot.dayOfWeek + 6) % 7]
    // The time range is always start-end, both HH:MM.
    const [start, end] = slot.timeRange.split('-')
    const interval = fromSlot(day, start, end)
    return { day, start, end, isLive: interval !== null && contains(interval, minute) }
  })
}
