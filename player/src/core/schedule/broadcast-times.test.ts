// Broadcast times of the "Radio Shows" modal, with the vectors that PHP reads
// in tests/php/unit/Schedule/BroadcastTimesTest.php.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import vectors from '../../../../tests/fixtures/broadcast-times-vectors.json'
import type { ProgramDefinition, Schedule, ScheduleDayKey } from 'src/types/global'
import {
  findNextBroadcast,
  formatDays,
  groupBroadcastTimes,
  toBroadcastSlots,
} from 'src/core/schedule/broadcast-times'
import { getAllProgramsWithSlots } from 'src/core/schedule/program-schedule'
import { getCurrentTimeInTimezone, getStationOffset } from 'src/core/clock/timezone'

type VectorSlot = { day: string; start: string; end: string; is_live: boolean }
type VectorGroup = { days: string[]; start: string; end: string; is_live: boolean }
type VectorNow = { day: string; time: string } | { utc: string; timezoneOffset: number }

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

const labels = vectors.labels as Record<ScheduleDayKey, string>

describe('group vectors', () => {
  describe.each(vectors.group)('group $id', (vector) => {
    it('gives the groups of the slots', () => {
      const slots = (vector.slots as VectorSlot[]).map((slot) => ({
        day: slot.day as ScheduleDayKey,
        start: slot.start,
        end: slot.end,
        isLive: slot.is_live,
      }))

      expect(groupBroadcastTimes(slots)).toEqual(
        (vector.expected as VectorGroup[]).map((group) => ({
          days: group.days,
          start: group.start,
          end: group.end,
          isLive: group.is_live,
        })),
      )
    })
  })
})

describe('format_days vectors', () => {
  describe.each(vectors.format_days)('format_days $id', (vector) => {
    it(`is "${vector.expected}"`, () => {
      expect(formatDays(vector.days as ScheduleDayKey[], labels)).toBe(vector.expected)
    })
  })
})

describe('format_days_separators vectors', () => {
  describe.each(vectors.format_days_separators)('format_days_separators $id', (vector) => {
    it(`is "${vector.expected}"`, () => {
      const separators = {
        range: (first: string, last: string) => `${first}${vector.range}${last}`,
        list: (list: string, day: string) => `${list}${vector.list}${day}`,
        last: (list: string, day: string) => `${list}${vector.last}${day}`,
      }

      expect(formatDays(vector.days as ScheduleDayKey[], labels, separators)).toBe(vector.expected)
    })
  })
})

describe('next vectors', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // A UTC instant goes through the station offset, as the player reads the clock.
  function stationNow(now: VectorNow): { dayOfWeek: number; currentTime: number } {
    if ('utc' in now) {
      vi.setSystemTime(new Date(now.utc))
      return getCurrentTimeInTimezone(getStationOffset(undefined, now.timezoneOffset))
    }
    const [hour, minute] = now.time.split(':').map(Number)
    return { dayOfWeek: DAYS.indexOf(now.day), currentTime: hour * 60 + minute }
  }

  describe.each(vectors.next)('next $id', (vector) => {
    it('gives the next broadcast or on air', () => {
      const slots = vector.slots.map((slot) => ({ ...slot, day: slot.day as ScheduleDayKey }))
      const { dayOfWeek, currentTime } = stationNow(vector.now as VectorNow)
      const expected = vector.expected === 'on-air' ? 'onAir' : vector.expected

      expect(findNextBroadcast(slots, dayOfWeek, currentTime)).toEqual(expected)
    })
  })
})

describe('toBroadcastSlots', () => {
  const MONDAY = 1
  const TUESDAY = 2
  const programs: ProgramDefinition[] = [
    { id: 'news', name: 'News' },
    { id: 'late', name: 'Late Night' },
  ]
  const news = (start: string, end: string) => ({ program_id: 'news', start, end })
  const schedule: Schedule = {
    monday: [
      news('00:00', '00:10'),
      news('01:00', '01:10'),
      { program_id: 'late', start: '23:00', end: '01:00' },
    ],
    tuesday: [news('00:00', '00:10'), news('01:00', '01:10')],
    sunday: [news('01:00', '01:10')],
  }

  function slotsOf(programId: string, dayOfWeek: number, currentTime: number) {
    const program = getAllProgramsWithSlots(schedule, programs, dayOfWeek, currentTime).find(
      (p) => p.programId === programId,
    )
    return toBroadcastSlots(program!.slots, dayOfWeek, currentTime)
  }

  it('gives each slot its day key, start, end and whether it is on air', () => {
    expect(slotsOf('news', MONDAY, 65)).toEqual([
      { day: 'sunday', start: '01:00', end: '01:10', isLive: false },
      { day: 'monday', start: '00:00', end: '00:10', isLive: false },
      { day: 'monday', start: '01:00', end: '01:10', isLive: true },
      { day: 'tuesday', start: '00:00', end: '00:10', isLive: false },
      { day: 'tuesday', start: '01:00', end: '01:10', isLive: false },
    ])
  })

  it('groups the hourly news of the program slots', () => {
    expect(groupBroadcastTimes(slotsOf('news', TUESDAY, 5))).toEqual([
      { days: ['monday', 'tuesday'], start: '00:00', end: '00:10', isLive: true },
      { days: ['monday', 'tuesday', 'sunday'], start: '01:00', end: '01:10', isLive: false },
    ])
  })

  it('is on air through the slot of yesterday crossing midnight', () => {
    expect(slotsOf('late', TUESDAY, 30)).toEqual([
      { day: 'monday', start: '23:00', end: '01:00', isLive: true },
    ])
  })
})
