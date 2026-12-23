// readConfig resolves the window.RADPLAPAG_* globals without touching window. The cases
// mirror the characterization of src/hooks/use-config.test.ts.
import { describe, expect, it } from 'vitest'
import { readConfig } from 'src/core/config/read-config'
import type { RawGlobals } from 'src/core/config/read-config'
import type { PluginConfig, ProgramDefinition, Schedule } from 'src/types/global'

const CONFIG: PluginConfig = {
  streamUrl: 'https://radio.test/live.mp3',
  siteTitle: 'Radio Test',
  hideTitle: true,
  showSong: true,
  siteLink: { url: 'https://site.test/' },
  backgroundImage: 'https://site.test/bg.jpg',
  logoImage: 'https://site.test/logo.png',
  introAudioUrl: 'https://site.test/intro.mp3',
  themeColor: 'blue',
  visualizer: 'bars',
  staticAnimation: 'sweep',
  staticAnimationColor: 'blue',
  timezoneOffset: -6,
  adminDiagnostics: { editUrl: 'https://site.test/wp-admin/post.php?post=7&action=edit' },
}
const PROGRAMS: ProgramDefinition[] = [{ id: '7', name: 'Morning Show', logoUrl: null }]
const SCHEDULE: Schedule = { monday: [{ program_id: '7', start: '08:00', end: '10:00' }] }

function read(config?: unknown, programs?: unknown, schedule?: unknown) {
  return readConfig({ config, programs, schedule } as RawGlobals)
}

describe('readConfig', () => {
  it('returns valid globals as they are', () => {
    expect(read(CONFIG, PROGRAMS, SCHEDULE)).toEqual({
      ...CONFIG,
      programs: PROGRAMS,
      schedule: SCHEDULE,
    })
  })

  it('falls back to safe defaults when the globals are missing', () => {
    expect(read()).toEqual({
      streamUrl: '',
      siteTitle: '',
      hideTitle: false,
      showSong: false,
      siteLink: null,
      backgroundImage: undefined,
      logoImage: undefined,
      introAudioUrl: undefined,
      themeColor: 'neutral',
      visualizer: 'oscilloscope',
      staticAnimation: 'dots',
      staticAnimationColor: 'red',
      timezoneOffset: 0,
      adminDiagnostics: null,
      programs: undefined,
      schedule: undefined,
    })
  })

  // The edit URL for administrators, only http(s) (ADR 0065).
  it.each([
    [{ editUrl: 'http://site.test/wp-admin/post.php?post=7&action=edit' }, true],
    [{ editUrl: 'HTTPS://site.test/wp-admin/post.php?post=7&action=edit' }, true],
    [{ editUrl: 'javascript:alert(1)' }, false],
    [{ editUrl: '/wp-admin/post.php?post=7' }, false],
    [{ editUrl: 7 }, false],
    [{}, false],
    ['https://site.test/wp-admin/', false],
    [[], false],
    [null, false],
    [undefined, false],
  ])('resolves adminDiagnostics %j (kept: %j)', (adminDiagnostics, kept) => {
    expect(read({ ...CONFIG, adminDiagnostics }).adminDiagnostics).toEqual(
      kept ? { editUrl: (adminDiagnostics as { editUrl: string }).editUrl } : null,
    )
  })

  it('keeps only editUrl from adminDiagnostics', () => {
    const adminDiagnostics = { editUrl: 'https://site.test/edit', extra: 'x' }
    expect(read({ ...CONFIG, adminDiagnostics }).adminDiagnostics).toEqual({
      editUrl: 'https://site.test/edit',
    })
  })

  // The link to the site home page: an http(s) url (ADR 0085).
  it.each([
    [{ url: 'https://site.test/' }, { url: 'https://site.test/' }],
    [{ url: 'HTTP://site.test/' }, { url: 'HTTP://site.test/' }],
    [{ url: 'javascript:alert(1)' }, null],
    [{ url: '/' }, null],
    [{ url: 7 }, null],
    [{}, null],
    ['https://site.test/', null],
    [null, null],
    [undefined, null],
  ])('resolves siteLink %j to %j', (siteLink, expected) => {
    expect(read({ ...CONFIG, siteLink }).siteLink).toEqual(expected)
  })

  it('keeps only url from siteLink', () => {
    const siteLink = { url: 'https://site.test/', name: 'My Site' }
    expect(read({ ...CONFIG, siteLink }).siteLink).toEqual({ url: 'https://site.test/' })
  })

  // Only true hides the station name (ADR 0054).
  it.each([
    [true, true],
    [false, false],
    ['1', false],
    [1, false],
    [undefined, false],
  ])('resolves hideTitle %j to %j', (hideTitle, expected) => {
    expect(read({ ...CONFIG, hideTitle }).hideTitle).toBe(expected)
  })

  // Only true shows the current song (ADR 0068).
  it.each([
    [true, true],
    [false, false],
    ['1', false],
    [1, false],
    [undefined, false],
  ])('resolves showSong %j to %j', (showSong, expected) => {
    expect(read({ ...CONFIG, showSong }).showSong).toBe(expected)
  })

  it('turns empty strings and null media URLs into undefined', () => {
    const config = read({ ...CONFIG, backgroundImage: '', logoImage: null, introAudioUrl: '' })

    expect(config.backgroundImage).toBeUndefined()
    expect(config.logoImage).toBeUndefined()
    expect(config.introAudioUrl).toBeUndefined()
  })

  it.each(['neutral', 'blue', 'green', 'red', 'orange', 'yellow', 'purple', 'pink'])(
    'accepts the theme color %s',
    (themeColor) => {
      expect(read({ ...CONFIG, themeColor }).themeColor).toBe(themeColor)
    },
  )

  it.each(['teal', 'Blue', '', 42])('replaces the theme color %j with neutral', (themeColor) => {
    expect(read({ ...CONFIG, themeColor }).themeColor).toBe('neutral')
  })

  it.each(['oscilloscope', 'bars', 'particles', 'waterfall', 'amplitude-bars'])(
    'accepts the visualizer %s',
    (visualizer) => {
      expect(read({ ...CONFIG, visualizer }).visualizer).toBe(visualizer)
    },
  )

  it.each(['spectrum', 'Bars', '', 'amplitude_bars'])(
    'replaces the visualizer %j with oscilloscope',
    (visualizer) => {
      expect(read({ ...CONFIG, visualizer }).visualizer).toBe('oscilloscope')
    },
  )

  // The static animation and its color, by id (ADR 0120).
  it.each(['dots', 'sweep', 'scanner'])('accepts the static animation %s', (staticAnimation) => {
    expect(read({ ...CONFIG, staticAnimation }).staticAnimation).toBe(staticAnimation)
  })

  it.each(['wave', 'Sweep', '', 42, null, undefined])(
    'replaces the static animation %j with dots',
    (staticAnimation) => {
      expect(read({ ...CONFIG, staticAnimation }).staticAnimation).toBe('dots')
    },
  )

  it.each(['red', 'white', 'green', 'blue', 'yellow', 'purple', 'orange', 'pink'])(
    'accepts the static animation color %s',
    (staticAnimationColor) => {
      expect(read({ ...CONFIG, staticAnimationColor }).staticAnimationColor).toBe(
        staticAnimationColor,
      )
    },
  )

  it.each(['neutral', 'Red', '#FF0033', '', 42, null, undefined])(
    'replaces the static animation color %j with red',
    (staticAnimationColor) => {
      expect(read({ ...CONFIG, staticAnimationColor }).staticAnimationColor).toBe('red')
    },
  )

  it.each([-12, -3.5, 0, 5.75, 14])('accepts the timezone offset %d', (timezoneOffset) => {
    expect(read({ ...CONFIG, timezoneOffset }).timezoneOffset).toBe(timezoneOffset)
  })

  it.each([-12.5, 14.5, Number.NaN, Infinity, '5', null])(
    'replaces the timezone offset %j with 0',
    (timezoneOffset) => {
      expect(read({ ...CONFIG, timezoneOffset }).timezoneOffset).toBe(0)
    },
  )

  // The site zone, or null with a manual offset (ADR 0046).
  it.each(['UTC', 'Asia/Kolkata', 'America/New_York'])('accepts the timezone %s', (timezone) => {
    expect(read({ ...CONFIG, timezone }).timezone).toBe(timezone)
  })

  it.each([null, undefined, '', 42, 'Not/AZone'])(
    'resolves the timezone %j to undefined',
    (timezone) => {
      expect(read({ ...CONFIG, timezone }).timezone).toBeUndefined()
    },
  )

  it('keeps timezoneOffset next to the timezone', () => {
    expect(read({ ...CONFIG, timezone: 'America/New_York' }).timezoneOffset).toBe(-6)
  })

  it('ignores programs that are not an array', () => {
    expect(read(CONFIG, { 7: PROGRAMS[0] }, SCHEDULE).programs).toBeUndefined()
  })

  it.each([null, 'monday', 0])('ignores the schedule %j', (schedule) => {
    expect(read(CONFIG, PROGRAMS, schedule).schedule).toBeUndefined()
  })

  // PHP prints an empty schedule as `{}` (K17, ADR 0045); an older `[]` is still
  // accepted, kept as is, and every consumer reads it as a schedule without slots.
  it('keeps an empty array as the schedule', () => {
    expect(read(CONFIG, PROGRAMS, []).schedule).toEqual([])
  })

  it('returns a new object on every call', () => {
    expect(read(CONFIG)).not.toBe(read(CONFIG))
  })
})
