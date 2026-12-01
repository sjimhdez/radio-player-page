import { useCallback, useId, useRef, useState } from 'react'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import Collapse from '@mui/material/Collapse'
import Accordion from '@mui/material/Accordion'
import AccordionSummary from '@mui/material/AccordionSummary'
import AccordionDetails from '@mui/material/AccordionDetails'
import { useTranslation } from 'react-i18next'
import useConfig from 'src/hooks/use-config'
import { getCurrentTimeInTimezone, getStationOffset } from 'src/core/clock/timezone'
import { getAllProgramsWithSlots, type ProgramWithSlots } from 'src/core/schedule/program-schedule'
import {
  findNextBroadcast,
  formatDays,
  groupBroadcastTimes,
  toBroadcastSlots,
  type DaySeparators,
} from 'src/core/schedule/broadcast-times'
import type { ScheduleDayKey } from 'src/types/global'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import Stack from '@mui/material/Stack'
import CloseIcon from '@mui/icons-material/Close'
import CircleIcon from '@mui/icons-material/Circle'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { CardMedia } from '@mui/material'

/** Schedule day key to i18n key */
const DAY_KEYS = {
  monday: 'playerPage.dayMonday',
  tuesday: 'playerPage.dayTuesday',
  wednesday: 'playerPage.dayWednesday',
  thursday: 'playerPage.dayThursday',
  friday: 'playerPage.dayFriday',
  saturday: 'playerPage.daySaturday',
  sunday: 'playerPage.daySunday',
} as const satisfies Record<ScheduleDayKey, string>

/**
 * Visually hidden: out of the layout and invisible, but still in the
 * accessibility tree (not display: none nor aria-hidden; ADR 0054)
 */
const visuallyHidden = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: 0,
  border: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
} as const

/** Props of a program card */
interface ProgramCardProps {
  /** The program and all its slots of the week */
  program: ProgramWithSlots
  /** Set on the card of the live program, to scroll to it */
  activeCardRef: React.RefObject<HTMLDivElement | null>
  /** Whether the extended description shows */
  expanded: boolean
  /** Shows or hides the extended description */
  onToggle: () => void
  /** Current day in the station's timezone (0=Sunday) */
  dayOfWeek: number
  /** Current time in the station's timezone, as minutes since midnight */
  currentTime: number
}

/**
 * The card of one program: its image, name, description, Live chip and its broadcast
 * times grouped by days, collapsed unless it is on air when the card mounts (ADR 0079).
 */
function ProgramCard({
  program,
  activeCardRef,
  expanded,
  onToggle,
  dayOfWeek,
  currentTime,
}: ProgramCardProps) {
  const { t } = useTranslation()
  const [timesOpen, setTimesOpen] = useState(program.isLive)
  const timesId = useId()
  const nameId = useId()

  const dayLabels = Object.fromEntries(
    Object.entries(DAY_KEYS).map(([day, key]) => [day, t(key)]),
  ) as Record<ScheduleDayKey, string>
  const separators: DaySeparators = {
    range: (first, last) => t('playerPage.dayRange', { first, last }),
    list: (list, day) => t('playerPage.dayList', { list, day }),
    last: (list, day) => t('playerPage.dayListLast', { list, day }),
  }
  const slots = toBroadcastSlots(program.slots, dayOfWeek, currentTime)
  const groups = groupBroadcastTimes(slots)
  const next = findNextBroadcast(slots, dayOfWeek, currentTime)
  const summary =
    next === null || next === 'onAir'
      ? null
      : t('playerPage.nextBroadcast', { day: dayLabels[next.day], time: next.start })

  return (
    <Card
      ref={program.isLive ? activeCardRef : undefined}
      sx={{
        borderBottom: '1px solid',
        borderBottomColor: 'divider',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'row' }}>
        {program.programLogoUrl && (
          <Stack
            direction="row"
            sx={{
              alignItems: 'start',
              justifyContent: 'center',
            }}
          >
            <CardMedia
              component="img"
              src={program.programLogoUrl}
              alt={program.programName}
              sx={{
                width: 128,
                height: 128,
                objectFit: 'cover',
                objectPosition: 'center',
              }}
            />
          </Stack>
        )}
        <CardContent sx={{ flex: 1, p: 'unset', px: 2, py: 2, '&:last-child': { pb: 0 } }}>
          <Stack
            sx={{
              px: 1,
              gap: 0.5,
              alignItems: 'start',
            }}
          >
            <Stack
              sx={{
                alignItems: 'start',
                gap: 1,
              }}
            >
              {program.isLive && (
                <Chip
                  label={
                    <Typography
                      variant="body2"
                      sx={{
                        fontWeight: 'bold',
                        textTransform: 'uppercase',
                      }}
                    >
                      {t('playerPage.scheduleLive')}
                    </Typography>
                  }
                  color="error"
                  size="small"
                  variant="outlined"
                  icon={<CircleIcon color="error" />}
                />
              )}
              <Typography
                id={nameId}
                variant="body1"
                sx={{
                  color: 'primary.light',
                }}
              >
                {program.programName || '—'}
              </Typography>
            </Stack>
            {program.programDescription && (
              <Typography
                variant="body2"
                sx={{
                  color: 'text.secondary',
                }}
              >
                {program.programDescription}
              </Typography>
            )}
            {program.programExtendedDescription && (
              <Button
                variant="text"
                size="small"
                onClick={onToggle}
                aria-expanded={expanded}
                color="inherit"
              >
                {expanded ? t('playerPage.showLess') : t('playerPage.showMore')}
              </Button>
            )}
            {program.programExtendedDescription && (
              <Stack sx={{ px: 0 }}>
                <Collapse in={expanded}>
                  <Typography variant="body2" component="div" sx={{ whiteSpace: 'pre-wrap' }}>
                    {program.programExtendedDescription}
                  </Typography>
                </Collapse>
              </Stack>
            )}
          </Stack>
        </CardContent>
      </Box>
      <Stack
        sx={{
          px: 3,
          py: 1,
        }}
      >
        {/* The next airing goes in the heading, open or collapsed, after a hidden comma for
            screen readers; on air it is left out, as the chip already says so. The description
            names the radio show, as every card has the same heading. The times are not a
            region: every card can be open at once. */}
        <Accordion
          expanded={timesOpen}
          onChange={(_, open) => setTimesOpen(open)}
          disableGutters
          elevation={0}
          square
          slotProps={{ region: { role: undefined, 'aria-labelledby': undefined } }}
          sx={{
            bgcolor: 'transparent',
            '&::before': { display: 'none' },
          }}
        >
          <AccordionSummary
            aria-controls={timesId}
            aria-describedby={nameId}
            expandIcon={<ExpandMoreIcon />}
            slotProps={{ content: { sx: { flexWrap: 'wrap', columnGap: 1.5 } } }}
            sx={{
              px: 0,
            }}
          >
            <Typography component="span" variant="body2" sx={{ fontWeight: 700 }}>
              {t('playerPage.transmissionTimes')}
              {summary !== null && (
                <Box component="span" sx={visuallyHidden}>
                  ,{' '}
                </Box>
              )}
            </Typography>
            {summary !== null && (
              <Typography
                component="span"
                variant="body2"
                sx={{
                  color: 'text.secondary',
                  alignSelf: 'center',
                }}
              >
                {summary}
              </Typography>
            )}
          </AccordionSummary>
          <AccordionDetails
            sx={{
              p: 0,
            }}
          >
            <Stack
              component="ul"
              sx={{
                gap: 0.5,
                m: 0,
                p: 0,
                pb: 1.5,
                listStyle: 'none',
              }}
            >
              {groups.map((group) => (
                <Typography
                  key={`${program.programId}-${group.start}-${group.end}`}
                  component="li"
                  variant="body2"
                  sx={{
                    color: 'text.secondary',
                  }}
                >
                  {t('playerPage.broadcastTime', {
                    days: formatDays(group.days, dayLabels, separators),
                    start: group.start,
                    end: group.end,
                  })}
                </Typography>
              ))}
            </Stack>
          </AccordionDetails>
        </Accordion>
      </Stack>
    </Card>
  )
}

/** Props of the all programs modal */
interface AllProgramsModalProps {
  /** Whether the modal is open */
  open: boolean
  /** Called when the modal closes */
  onClose: () => void
}

/**
 * The all programs modal: every program of the schedule by name, each card with its
 * image, name and all its slots of the week, and a "Live" chip while it is on air. It
 * looks like ScheduleModal.
 */
const AllProgramsModal = ({ open, onClose }: AllProgramsModalProps) => {
  const { t } = useTranslation()
  const config = useConfig()
  const schedule = config.schedule
  const programs = config.programs
  const { dayOfWeek: currentDayOfWeek, currentTime } = getCurrentTimeInTimezone(
    getStationOffset(config.timezone, config.timezoneOffset),
  )

  const programsWithSlots: ProgramWithSlots[] = getAllProgramsWithSlots(
    schedule,
    programs,
    currentDayOfWeek,
    currentTime,
  )

  const activeCardRef = useRef<HTMLDivElement | null>(null)
  const [expandedProgramId, setExpandedProgramId] = useState<string | null>(null)

  const handleToggleExpand = useCallback((programId: string) => {
    setExpandedProgramId((prev) => (prev === programId ? null : programId))
  }, [])

  const scrollToActiveProgram = useCallback(() => {
    activeCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [])

  return (
    <Dialog
      open={open}
      onClose={onClose}
      slotProps={{
        transition: {
          onEntered: scrollToActiveProgram,
        },
      }}
    >
      <DialogTitle sx={{ bgcolor: 'background.paper' }}>
        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
          }}
        >
          {t('playerPage.viewAllPrograms')}
          <IconButton aria-label={t('playerPage.allProgramsClose')} onClick={onClose} size="small">
            <CloseIcon />
          </IconButton>
        </Stack>
      </DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        <Stack
          sx={{
            // On phones the dialog is full screen and the list fills what the title leaves
            height: { xs: '100%', sm: 'auto' },
            maxHeight: { xs: 'none', sm: '70vh' },
            overflow: 'auto',
            bgcolor: 'background.paper',
          }}
        >
          <Box>
            {programsWithSlots.length === 0 ? (
              <Typography>{t('playerPage.allProgramsEmpty')}</Typography>
            ) : (
              programsWithSlots.map((program) => (
                <Box key={program.programId}>
                  <ProgramCard
                    program={program}
                    activeCardRef={activeCardRef}
                    expanded={expandedProgramId === program.programId}
                    onToggle={() => handleToggleExpand(program.programId)}
                    dayOfWeek={currentDayOfWeek}
                    currentTime={currentTime}
                  />
                </Box>
              ))
            )}
          </Box>
        </Stack>
      </DialogContent>
    </Dialog>
  )
}

export default AllProgramsModal
