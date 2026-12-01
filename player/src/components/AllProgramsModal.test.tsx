// The broadcast times of each card: grouped by days, collapsed unless the radio show is
// on air when the modal opens, and with the next broadcast in the heading, open or collapsed,
// unless the radio show is on air (ADR 0079, ADR 0082).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import 'src/config/i18n'
import AllProgramsModal from 'src/components/AllProgramsModal'
import type { PluginConfig, ProgramDefinition, Schedule, ScheduleDayKey } from 'src/types/global'

const WEEKDAYS: ScheduleDayKey[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
const WEEK: ScheduleDayKey[] = [...WEEKDAYS, 'saturday', 'sunday']

const PROGRAMS: ProgramDefinition[] = [
  { id: '1', name: 'Morning Show' },
  { id: '2', name: 'News' },
]

// 2026-10-19 is a Monday; at 08:30 UTC the Morning Show is on air and the News is not.
const SCHEDULE: Schedule = Object.fromEntries(
  WEEK.map((day) => [
    day,
    [
      ...(WEEKDAYS.includes(day) ? [{ program_id: '1', start: '08:00', end: '09:00' }] : []),
      { program_id: '2', start: '12:00', end: '12:10' },
      { program_id: '2', start: '18:00', end: '18:10' },
    ],
  ]),
)

const noop = () => {}

/** The card of a radio show */
function card(name: string) {
  const card = screen.getByText(name, { exact: true }).closest('.MuiCard-root')
  if (!(card instanceof HTMLElement)) throw new Error(`No card for ${name}`)
  return card
}

/** The Broadcast Times button of a radio show */
function timesButton(name: string) {
  return within(card(name)).getByRole('button', { name: /^Broadcast Times/ })
}

/** The element a button controls */
function controlled(button: HTMLElement) {
  const id = button.getAttribute('aria-controls')
  return id === null ? null : document.getElementById(id)
}

/** The text of the elements that describe a button, joined by a space */
function description(button: HTMLElement) {
  return (button.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent)
    .join(' ')
}

/** The text of the Broadcast Times heading of a radio show */
function headingText(name: string) {
  return within(card(name)).getByRole('heading', { level: 3 }).textContent
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-10-19T08:30:00Z'))
  window.RADPLAPAG_CONFIG = { streamUrl: '', siteTitle: '', timezoneOffset: 0 } as PluginConfig
  window.RADPLAPAG_PROGRAMS = PROGRAMS
  window.RADPLAPAG_SCHEDULE = SCHEDULE
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(noop)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  delete window.RADPLAPAG_CONFIG
  delete window.RADPLAPAG_PROGRAMS
  delete window.RADPLAPAG_SCHEDULE
})

describe('AllProgramsModal broadcast times', () => {
  it('collapses the times of a radio show off air and says when it next airs', () => {
    render(<AllProgramsModal open onClose={noop} />)
    const button = timesButton('News')

    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(controlled(button)).not.toBeNull()
    expect(headingText('News')).toBe('Broadcast Times, Next airs Monday at 12:00')
    expect(description(button)).toBe('News')
  })

  it('does not make a landmark of the times, as every card can be open at once', () => {
    render(<AllProgramsModal open onClose={noop} />)
    const times = controlled(timesButton('Morning Show'))

    expect(times).not.toBeNull()
    expect(times?.hasAttribute('role')).toBe(false)
    expect(times?.hasAttribute('aria-labelledby')).toBe(false)
  })

  it('opens the times of the radio show on air, described only by its name', () => {
    render(<AllProgramsModal open onClose={noop} />)
    const button = timesButton('Morning Show')

    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(description(button)).toBe('Morning Show')
    expect(headingText('Morning Show')).toBe('Broadcast Times')
    expect(controlled(button)?.textContent).toBe('Monday to Friday, 08:00 to 09:00')
  })

  it('opens and closes the times with the button', () => {
    render(<AllProgramsModal open onClose={noop} />)
    const button = timesButton('News')

    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(headingText('News')).toBe('Broadcast Times, Next airs Monday at 12:00')

    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(headingText('News')).toBe('Broadcast Times, Next airs Monday at 12:00')
  })

  it('lists one item per start and end, with the days grouped Monday to Sunday', () => {
    render(<AllProgramsModal open onClose={noop} />)
    const list = controlled(timesButton('News'))

    expect([...(list?.querySelectorAll('ul > li') ?? [])].map((line) => line.textContent)).toEqual([
      'Monday to Sunday, 12:00 to 12:10',
      'Monday to Sunday, 18:00 to 18:10',
    ])
  })

  it('keeps each card open or closed when its radio show goes on or off air', () => {
    const { rerender } = render(<AllProgramsModal open onClose={noop} />)

    act(() => {
      vi.setSystemTime(new Date('2026-10-19T12:05:00Z'))
    })
    rerender(<AllProgramsModal open onClose={noop} />)

    expect(timesButton('Morning Show').getAttribute('aria-expanded')).toBe('true')
    expect(timesButton('News').getAttribute('aria-expanded')).toBe('false')
    expect(headingText('News')).toBe('Broadcast Times')
  })
})
