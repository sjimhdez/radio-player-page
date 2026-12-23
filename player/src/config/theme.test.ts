// The static animation colors are the palette of the color schemes, by id, apart from
// the scheme of the station (ADR 0120).
import { describe, expect, it } from 'vitest'
import { getTheme, STATIC_ANIMATION_COLORS } from 'src/config/theme'

describe('STATIC_ANIMATION_COLORS', () => {
  it('maps each color id to its hex, red first', () => {
    expect(STATIC_ANIMATION_COLORS).toEqual({
      red: '#FF0033',
      white: '#FFFFFF',
      green: '#44D62C',
      blue: '#009ACE',
      yellow: '#FFE900',
      purple: '#EA27C2',
      orange: '#FFAA4D',
      pink: '#FF3EB5',
    })
  })

  it.each(['red', 'green', 'blue', 'yellow', 'purple', 'orange', 'pink'] as const)(
    'takes %s from the primary color of its color scheme',
    (id) => {
      expect(STATIC_ANIMATION_COLORS[id]).toBe(getTheme(id).palette.primary.main)
    },
  )

  it('takes white from the neutral color scheme', () => {
    expect(STATIC_ANIMATION_COLORS.white).toBe(getTheme('neutral').palette.primary.main)
  })
})
