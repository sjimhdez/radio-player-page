import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { useTranslation } from 'react-i18next'
import type { SiteLink as SiteLinkConfig } from 'src/types/global'

/** Props of the link to the site */
interface SiteLinkProps {
  /** The home page URL, from siteLink */
  siteLink: SiteLinkConfig
}

/**
 * The link to the site home page, in a new tab so the stream keeps playing; the page
 * header places it at the start of its row. Its name starts with the text of its
 * tooltip and adds, for screen readers, that it opens a new tab (ADR 0085).
 */
const SiteLink = ({ siteLink }: SiteLinkProps) => {
  const { t } = useTranslation()
  return (
    <Tooltip title={t('playerPage.siteLink')} placement="bottom" arrow>
      <IconButton
        component="a"
        href={siteLink.url}
        target="_blank"
        rel="noopener"
        aria-label={t('playerPage.siteLinkLabel')}
        sx={{
          width: 40,
          height: 40,
          color: 'text.secondary',
          // Over the a:hover color of index.css, which would lose contrast on the background
          '&:hover': { color: 'text.secondary' },
          // Pushes the clock, if any, to the end of the row
          marginInlineEnd: 'auto',
        }}
      >
        <ArrowBackIcon
          fontSize="small"
          // The header inherits dir from <html>: in RTL the arrow points the other way
          sx={{ '[dir="rtl"] &': { transform: 'scaleX(-1)' } }}
        />
      </IconButton>
    </Tooltip>
  )
}

export default SiteLink
