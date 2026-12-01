<?php
/**
 * Window of the new year survey.
 *
 * @package radio-player-page
 * @since 3.7.0
 */

namespace RadioPlayerPage\Survey;

defined( 'ABSPATH' ) || exit;

/**
 * Decides whether the survey notice shows (ADR 0080).
 *
 * It shows from DELAY seconds after the start mark until the end of the window,
 * excluded, and hides once the user dismisses it.
 * Receives the current time and never reads it.
 *
 * @since 3.7.0
 */
final class Survey_Window {

	/**
	 * Seconds from the start mark to the first invitation: 48 hours, so the
	 * administrator sees the changes of the release before the survey.
	 *
	 * @since 3.7.0
	 */
	const DELAY = 172800;

	/**
	 * The survey form, without parameters: nothing about the site goes with the link.
	 *
	 * @since 3.7.0
	 */
	const URL = 'https://forms.gle/5qgyR9FZkwvSpqAv9';

	/**
	 * Current Unix time.
	 *
	 * @var int
	 */
	private $now;

	/**
	 * Unix time of the start mark, or null without one.
	 *
	 * @var int|null
	 */
	private $since;

	/**
	 * Whether the current user dismissed the notice.
	 *
	 * @var bool
	 */
	private $dismissed;

	/**
	 * Unix time the window ends, excluded.
	 *
	 * @var int
	 */
	private $end;

	/**
	 * Creates the window.
	 *
	 * @since 3.7.0
	 *
	 * @param int      $now       Current Unix time.
	 * @param int|null $since     Unix time of the start mark (radplapag_survey_since), or null.
	 * @param bool     $dismissed Whether the current user dismissed the notice.
	 * @param int      $end       Unix time the window ends, excluded.
	 */
	public function __construct( int $now, ?int $since, bool $dismissed, int $end ) {
		$this->now       = $now;
		$this->since     = $since;
		$this->dismissed = $dismissed;
		$this->end       = $end;
	}

	/**
	 * Whether the dismissible notice shows.
	 *
	 * @since 3.7.0
	 *
	 * @return bool
	 */
	public function shows_notice(): bool {
		return ! $this->dismissed && $this->is_open();
	}

	/**
	 * Whether now is inside the window.
	 *
	 * @return bool
	 */
	private function is_open(): bool {
		return null !== $this->since
			&& $this->now >= $this->since + self::DELAY
			&& $this->now < $this->end;
	}
}
