import type { CSSProperties } from 'react'
import Stack from '@mui/material/Stack'
import Box from '@mui/material/Box'
import { STATIC_ANIMATION_COLORS } from 'src/config/theme'
import type { StaticAnimationColorId, StaticAnimationId } from 'src/types/global'

/** Props of the static animation */
interface StaticAnimationProps {
  /** The animation the admin chose */
  variant: StaticAnimationId
  /** The color id, painted with its hex from the palette */
  color: StaticAnimationColorId
}

/** The glow of the dots, also on the spot of the sweep */
const glow = (hex: string) =>
  `0 0 10px ${hex}, 0 0 20px ${hex}, 0 0 40px ${hex}, 0 0 60px ${hex}, 0 0 80px ${hex}, 0 0 100px ${hex}`

/** Ten dots that grow in a chain */
const Dots = ({ hex }: { hex: string }) => (
  <Box
    component="div"
    className="loader"
    data-static-animation="dots"
    sx={{
      position: 'relative',
      display: 'flex',
      '& .dot': {
        position: 'relative',
        display: 'block',
        width: '10px',
        height: '10px',
        background: hex,
        boxShadow: glow(hex),
        margin: '10px 5px 0',
        transform: 'scale(0.1)',
        borderRadius: '50%',
        animation: 'animatePlayingDot 2s linear infinite',
        // Still and full size under "reduce motion" (the theme
        // stops the animation)
        '@media (prefers-reduced-motion: reduce)': { transform: 'none' },
      },
      '& .dot:nth-of-type(1)': { animationDelay: 'calc(0.1s * 0)' },
      '& .dot:nth-of-type(2)': { animationDelay: 'calc(0.1s * 1)' },
      '& .dot:nth-of-type(3)': { animationDelay: 'calc(0.1s * 2)' },
      '& .dot:nth-of-type(4)': { animationDelay: 'calc(0.1s * 3)' },
      '& .dot:nth-of-type(5)': { animationDelay: 'calc(0.1s * 4)' },
      '& .dot:nth-of-type(6)': { animationDelay: 'calc(0.1s * 5)' },
      '& .dot:nth-of-type(7)': { animationDelay: 'calc(0.1s * 6)' },
      '& .dot:nth-of-type(8)': { animationDelay: 'calc(0.1s * 7)' },
      '& .dot:nth-of-type(9)': { animationDelay: 'calc(0.1s * 8)' },
      '& .dot:nth-of-type(10)': { animationDelay: 'calc(0.1s * 9)' },
    }}
  >
    {[...Array(10)].map((_, i) => (
      <Box key={i} component="div" className="dot" />
    ))}
  </Box>
)

/** A dim line with a glowing spot that runs along it, left to right */
const Sweep = ({ hex }: { hex: string }) => (
  <Box
    component="div"
    className="loader"
    data-static-animation="sweep"
    sx={{
      position: 'relative',
      width: '200px',
      height: '20px',
      '& .line': {
        position: 'absolute',
        left: '5px',
        right: '5px',
        top: '13px',
        height: '4px',
        borderRadius: '2px',
        background: hex,
        opacity: 0.35,
        // The whole line, without the spot, under "reduce motion"
        '@media (prefers-reduced-motion: reduce)': { opacity: 1 },
      },
      '& .spot': {
        position: 'absolute',
        left: '5px',
        top: '11px',
        width: '40px',
        height: '8px',
        borderRadius: '4px',
        background: hex,
        boxShadow: glow(hex),
        opacity: 0,
        animation: 'animateStaticSweep 1.7s ease infinite',
      },
    }}
  >
    <Box component="div" className="line" />
    <Box component="div" className="spot" />
  </Box>
)

/**
 * Twenty squares side by side on a dim row, with a light that crosses them left to right
 * and leaves a trail of about six. Only opacity animates; the dim row is a layer of its
 * own, since the opacity of an element also dims its pseudo-elements.
 */
const Scanner = ({ hex }: { hex: string }) => (
  <Box
    component="div"
    className="loader"
    data-static-animation="scanner"
    sx={{
      position: 'relative',
      display: 'flex',
      paddingTop: '10px',
      '&::before': {
        content: "''",
        position: 'absolute',
        left: 0,
        right: 0,
        top: '10px',
        height: '10px',
        background: hex,
        opacity: 0.15,
      },
      '& .square': {
        position: 'relative',
        display: 'block',
        width: '10px',
        height: '10px',
      },
      // 38 steps of 0.065 s: 19 across and 19 dark. The negative delay of each square
      // starts it already running; the light fades in 16% of the cycle, about six squares.
      '& .square::before': {
        content: "''",
        position: 'absolute',
        inset: 0,
        background: hex,
        boxShadow: `0 0 6px ${hex}, 0 0 14px ${hex}, 0 0 28px ${hex}`,
        opacity: 0,
        animation: 'animateStaticScanner 2.47s linear infinite',
        animationDelay: 'calc(var(--i) * 0.065s - 2.47s)',
        // The row lit, brighter in the middle six, under "reduce motion"
        '@media (prefers-reduced-motion: reduce)': { opacity: 0.6 },
      },
      '& .square:nth-of-type(n + 8):nth-of-type(-n + 13)::before': {
        '@media (prefers-reduced-motion: reduce)': { opacity: 1 },
      },
    }}
  >
    {[...Array(20)].map((_, i) => (
      <Box key={i} component="div" className="square" style={{ '--i': i } as CSSProperties} />
    ))}
  </Box>
)

/** The drawing of each static animation */
const VARIANTS = { dots: Dots, sweep: Sweep, scanner: Scanner } as const

/**
 * The static animation the admin chose, in its color, shown by the StreamInfo while it
 * plays without a visualizer (WebKit, a source without CORS, reduced motion; ADR 0031,
 * 0033, 0072). Every variant fills the same 200 x 20 px box and has its own still frame
 * under "reduce motion" (ADR 0120). Decorative: no role nor text.
 */
const StaticAnimation = ({ variant, color }: StaticAnimationProps) => {
  const Variant = VARIANTS[variant]

  return (
    <Stack
      sx={{
        gap: 1,
        alignItems: 'center',
      }}
    >
      <Variant hex={STATIC_ANIMATION_COLORS[color]} />
    </Stack>
  )
}

export default StaticAnimation
