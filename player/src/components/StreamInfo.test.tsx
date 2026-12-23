// With hideTitle the station name stays as the h1, with its accessible name, but is
// hidden visually (ADR 0054).
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'
import 'src/config/i18n'
import { getTheme } from 'src/config/theme'
import StreamInfo from 'src/components/StreamInfo'
import type { StaticAnimationColorId, StaticAnimationId } from 'src/types/global'

vi.mock('src/hooks/use-program-schedule', () => ({
  default: () => ({ active: null, incoming: null }),
}))

function renderStreamInfo(hideTitle?: boolean) {
  render(
    <StreamInfo
      title="Radio One"
      logoImage="https://site.test/logo.png"
      isPlaying={false}
      canVisualize={false}
      loading={false}
      hideTitle={hideTitle}
    />,
  )
  return screen.getByRole('heading', { level: 1, name: 'Radio One' })
}

describe('StreamInfo title', () => {
  it('hides the h1 visually and keeps its accessible name with hideTitle', () => {
    const heading = renderStreamInfo(true)
    const style = getComputedStyle(heading)

    expect(heading.getAttribute('aria-hidden')).toBeNull()
    expect(style.position).toBe('absolute')
    expect(style.width).toBe('1px')
    expect(style.height).toBe('1px')
    expect(style.overflow).toBe('hidden')
    expect(style.whiteSpace).toBe('nowrap')
    // happy-dom does not compute the legacy clip; clip-path is its modern twin
    expect(style.clipPath).toBe('inset(50%)')
    expect(style.display).not.toBe('none')
    expect(style.visibility).not.toBe('hidden')
  })

  it.each([false, undefined])('shows the h1 with hideTitle %s', (hideTitle) => {
    const heading = renderStreamInfo(hideTitle)
    const style = getComputedStyle(heading)

    expect(heading.getAttribute('aria-hidden')).toBeNull()
    expect(style.position).not.toBe('absolute')
    expect(style.width).not.toBe('1px')
  })

  it('keeps the name in the alt of the logo with hideTitle', () => {
    renderStreamInfo(true)

    expect(screen.getByRole('img').getAttribute('alt')).toContain('Radio One')
  })
})

// The current song, below the name and above the program, as plain text with a prefix
// only for screen readers, and never announced (ADR 0068).
describe('StreamInfo song', () => {
  function renderWithSong(song?: string | null) {
    render(
      <StreamInfo title="Radio One" isPlaying canVisualize={false} loading={false} song={song} />,
    )
  }

  const songLine = () =>
    Array.from(document.querySelectorAll('p')).find(
      (p) => p.querySelector('span')?.textContent === 'Now playing:',
    ) ?? null

  it.each([undefined, null])('has no line with the song %s', (song) => {
    renderWithSong(song)
    expect(songLine()).toBeNull()
  })

  it('shows the song below the name, with a prefix for screen readers', () => {
    renderWithSong('Bee Gees - You Win Again')
    const line = songLine()!
    expect(line.textContent).toBe('Now playing: Bee Gees - You Win Again')
    const prefix = line.querySelector('span')!
    expect(prefix.textContent).toBe('Now playing:')
    expect(getComputedStyle(prefix).clipPath).toBe('inset(50%)')
    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('is not announced: no live region and no status role', () => {
    renderWithSong('A - B')
    const line = songLine()!
    expect(line.closest('[aria-live]')).toBeNull()
    expect(line.closest('[role="status"]')).toBeNull()
  })

  it('shows markup from the server as text', () => {
    renderWithSong('<b>Bold</b> <img src=x onerror=alert(1)>')
    const line = songLine()!
    expect(line.querySelector('b, img')).toBeNull()
    expect(line.textContent).toContain('<b>Bold</b>')
  })
})

// The status region says it connects on the first load and while it reconnects, but not
// while the playing stream buffers (K60, K129).
describe('StreamInfo connecting', () => {
  function renderLoading(props: { isPlaying: boolean; loading: boolean; reconnecting?: boolean }) {
    render(<StreamInfo title="Radio One" logoImage={null} canVisualize={false} {...props} />)
    return screen.getByRole('status')
  }

  it('says it connects on the first load', () => {
    expect(renderLoading({ isPlaying: false, loading: true }).textContent).toBe('Connecting...')
  })

  it('says it connects while it reconnects, with the status still playing', () => {
    expect(renderLoading({ isPlaying: true, loading: true, reconnecting: true }).textContent).toBe(
      'Connecting...',
    )
  })

  it('says nothing while the playing stream buffers (K60)', () => {
    expect(renderLoading({ isPlaying: true, loading: true }).textContent).toBe('')
  })
})

// Characterization of the static animation: the ten playing dots while it plays without
// a visualizer (ADR 0031, 0072). Their color was the dark theme's error.main until the
// static animation color replaced it (ADR 0120).
describe('StreamInfo static animation', () => {
  function renderPlaying(
    props: {
      isPlaying?: boolean
      canVisualize?: boolean
      variant?: StaticAnimationId
      color?: StaticAnimationColorId
    } = {},
  ) {
    render(
      <ThemeProvider theme={getTheme('blue')}>
        <StreamInfo
          title="Radio One"
          isPlaying={props.isPlaying ?? true}
          canVisualize={props.canVisualize ?? false}
          loading={false}
          staticAnimation={props.variant}
          staticAnimationColor={props.color}
        />
      </ThemeProvider>,
    )
  }

  const loader = () => document.querySelector<HTMLElement>('.loader')
  const dots = () => Array.from(document.querySelectorAll<HTMLElement>('.loader .dot'))

  it('shows while it plays without a visualizer', () => {
    renderPlaying()
    expect(loader()).not.toBeNull()
    expect(loader()!.closest('.MuiCollapse-root')).not.toBeNull()
  })

  it.each([
    [false, false],
    [true, true],
    [false, true],
  ])('is not mounted with isPlaying %s and canVisualize %s', (isPlaying, canVisualize) => {
    renderPlaying({ isPlaying, canVisualize })
    expect(loader()).toBeNull()
  })

  it('has ten dots in a flex row, with no role nor text', () => {
    renderPlaying()
    expect(dots()).toHaveLength(10)
    expect(getComputedStyle(loader()!).display).toBe('flex')
    expect(getComputedStyle(loader()!).position).toBe('relative')
    expect(loader()!.textContent).toBe('')
    expect(loader()!.closest('[role]')).toBeNull()
  })

  it('draws each dot as a 10 px circle scaled down', () => {
    renderPlaying()
    for (const dot of dots()) {
      const style = getComputedStyle(dot)
      expect(style.display).toBe('block')
      expect(style.width).toBe('10px')
      expect(style.height).toBe('10px')
      expect(style.margin).toBe('10px 5px 0px')
      expect(style.borderRadius).toBe('50%')
      expect(style.transform).toBe('scale(0.1)')
    }
  })

  it('animates the dots in a chain, 0.1 s apart', () => {
    renderPlaying()
    dots().forEach((dot, i) => {
      const style = getComputedStyle(dot)
      expect(style.animation).toBe('animatePlayingDot 2s linear infinite')
      expect(style.animationDelay).toBe(`calc(0.1s * ${i})`)
    })
  })

  // Replaces the characterization of error.main (#f44336), on purpose (ADR 0120)
  it.each([
    [undefined, '#FF0033'],
    ['green', '#44D62C'],
  ] as const)('paints the dots and their glow in the color %s (%s)', (color, hex) => {
    renderPlaying({ color })
    const style = getComputedStyle(dots()[0])
    expect(style.backgroundColor).toBe(hex)
    expect(style.boxShadow).toBe(
      [10, 20, 40, 60, 80, 100].map((blur) => `0 0 ${blur}px ${hex}`).join(','),
    )
  })

  // happy-dom does not evaluate the media query: the rule is read from the style sheet
  it('shows the dots at full size under "reduce motion"', () => {
    renderPlaying()
    const loaderClass = Array.from(loader()!.classList).find((name) => name.startsWith('css-'))
    const css = Array.from(document.querySelectorAll('style'))
      .map((style) => style.textContent)
      .join('\n')
    expect(css).toContain(
      `@media (prefers-reduced-motion: reduce){.${loaderClass} .dot{-webkit-transform:none;-moz-transform:none;-ms-transform:none;transform:none;}}`,
    )
  })
})

// The static animation the admin chose, dots by default (ADR 0120).
describe('StreamInfo static animation variant', () => {
  it.each([
    [undefined, 'dots'],
    ['sweep', 'sweep'],
    ['scanner', 'scanner'],
  ] as const)('shows the static animation %s as %s', (variant, shown) => {
    render(
      <StreamInfo
        title="Radio One"
        isPlaying
        canVisualize={false}
        loading={false}
        staticAnimation={variant}
      />,
    )
    expect(document.querySelector<HTMLElement>('.loader')!.dataset.staticAnimation).toBe(shown)
  })
})
