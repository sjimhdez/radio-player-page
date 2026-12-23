// The static animations the admin chooses, each in the 200 x 20 px box of the dots and
// with its own still frame under "reduce motion" (ADR 0120). The dots are characterized
// in StreamInfo.test.tsx.
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import StaticAnimation from 'src/components/StaticAnimation'
import type { StaticAnimationColorId, StaticAnimationId } from 'src/types/global'

function renderAnimation(variant: StaticAnimationId, color: StaticAnimationColorId = 'red') {
  render(<StaticAnimation variant={variant} color={color} />)
  return document.querySelector<HTMLElement>('.loader')!
}

/** The rules of the style sheets, as Emotion writes them */
function css() {
  return Array.from(document.querySelectorAll('style'))
    .map((style) => style.textContent)
    .join('\n')
}

/** The Emotion class of an element */
function cssClass(element: HTMLElement) {
  return Array.from(element.classList).find((name) => name.startsWith('css-'))
}

/** The glow of the dots, in a color */
const glow = (hex: string) =>
  [10, 20, 40, 60, 80, 100].map((blur) => `0 0 ${blur}px ${hex}`).join(',')

describe('StaticAnimation', () => {
  it.each(['dots', 'sweep', 'scanner'] as const)(
    'names the variant %s on the loader, with no role nor text',
    (variant) => {
      const loader = renderAnimation(variant)
      expect(loader.dataset.staticAnimation).toBe(variant)
      expect(loader.textContent).toBe('')
      expect(loader.closest('[role]')).toBeNull()
    },
  )
})

describe('StaticAnimation sweep', () => {
  it('fills the box of the dots', () => {
    const style = getComputedStyle(renderAnimation('sweep'))
    expect(style.position).toBe('relative')
    expect(style.width).toBe('200px')
    expect(style.height).toBe('20px')
  })

  it('draws a dim line of 190 x 4 px in the color', () => {
    const line = renderAnimation('sweep', 'blue').querySelector<HTMLElement>('.line')!
    const style = getComputedStyle(line)
    expect(style.position).toBe('absolute')
    expect([style.left, style.right, style.top, style.height]).toEqual([
      '5px',
      '5px',
      '13px',
      '4px',
    ])
    expect(style.borderRadius).toBe('2px')
    expect(style.backgroundColor).toBe('#009ACE')
    expect(style.opacity).toBe('0.35')
  })

  it('runs a glowing spot of 40 x 8 px along the line', () => {
    const spot = renderAnimation('sweep', 'blue').querySelector<HTMLElement>('.spot')!
    const style = getComputedStyle(spot)
    expect(style.position).toBe('absolute')
    expect([style.left, style.top, style.width, style.height]).toEqual([
      '5px',
      '11px',
      '40px',
      '8px',
    ])
    expect(style.borderRadius).toBe('4px')
    expect(style.backgroundColor).toBe('#009ACE')
    expect(style.boxShadow).toBe(glow('#009ACE'))
    expect(style.opacity).toBe('0')
    expect(style.animation).toBe('animateStaticSweep 1.7s ease infinite')
  })

  // happy-dom does not evaluate the media query: the rule is read from the style sheet
  it('shows the whole line, without the spot, under "reduce motion"', () => {
    const loader = renderAnimation('sweep')
    expect(css()).toContain(
      `@media (prefers-reduced-motion: reduce){.${cssClass(loader)} .line{opacity:1;}}`,
    )
  })
})

describe('StaticAnimation scanner', () => {
  /** The declarations of the rule of the loader class plus `selector`, from the style sheet */
  function rule(loader: HTMLElement, selector: string) {
    const start = `.${cssClass(loader)}${selector}{`
    const sheet = css()
    const at = sheet.indexOf(start)
    expect(at).toBeGreaterThanOrEqual(0)
    return sheet.slice(at + start.length, sheet.indexOf('}', at))
  }

  it('lines up twenty squares of 10 px in the row of the dots', () => {
    const loader = renderAnimation('scanner')
    const style = getComputedStyle(loader)
    expect(style.position).toBe('relative')
    expect(style.display).toBe('flex')
    expect(style.paddingTop).toBe('10px')
    const squares = loader.querySelectorAll<HTMLElement>('.square')
    expect(squares).toHaveLength(20)
    for (const square of squares) {
      const squareStyle = getComputedStyle(square)
      expect([squareStyle.width, squareStyle.height]).toEqual(['10px', '10px'])
      expect(squareStyle.position).toBe('relative')
    }
  })

  it('draws the dim row on a layer of its own', () => {
    const loader = renderAnimation('scanner', 'pink')
    expect(rule(loader, '::before')).toBe(
      "content:'';position:absolute;left:0;right:0;top:10px;height:10px;background:#FF3EB5;opacity:0.15;",
    )
  })

  it('runs a light with a short glow across the squares, left to right', () => {
    const loader = renderAnimation('scanner', 'pink')
    const light = rule(loader, ' .square::before')
    expect(light).toContain('background:#FF3EB5;')
    expect(light).toContain('box-shadow:0 0 6px #FF3EB5,0 0 14px #FF3EB5,0 0 28px #FF3EB5;')
    expect(light).toContain('opacity:0;')
    // 38 steps of 0.065 s: 19 across and 19 dark
    expect(light).toContain('animation:animateStaticScanner 2.47s linear infinite;')
    expect(light).toContain('animation-delay:calc(var(--i) * 0.065s - 2.47s);')
    loader.querySelectorAll<HTMLElement>('.square').forEach((square, i) => {
      expect(square.style.getPropertyValue('--i')).toBe(String(i))
    })
  })

  it('lights the row, brighter in the middle six squares, under "reduce motion"', () => {
    const loader = renderAnimation('scanner')
    const cls = cssClass(loader)
    expect(css()).toContain(
      `@media (prefers-reduced-motion: reduce){.${cls} .square::before{opacity:0.6;}}`,
    )
    expect(css()).toContain(
      `@media (prefers-reduced-motion: reduce){.${cls} .square:nth-of-type(n + 8):nth-of-type(-n + 13)::before{opacity:1;}}`,
    )
  })
})
