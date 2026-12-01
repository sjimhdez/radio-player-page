<?php
/**
 * Notice of the new year survey.
 *
 * @package radio-player-page
 * @since 3.7.0
 */

namespace RadioPlayerPage\WP;

use DateTimeImmutable;
use RadioPlayerPage\Survey\Survey_Window;

defined( 'ABSPATH' ) || exit;

/**
 * Reads the start mark and the dismissal, asks Survey_Window and returns the escaped
 * HTML of the notice (ADR 0080).
 *
 * Receives the current time, so the tests do not depend on the real date.
 *
 * @since 3.7.0
 */
final class Survey_Notice {

	/**
	 * End of the window, excluded: January 31, 2027 at 00:00, site time.
	 *
	 * @since 3.7.0
	 */
	const END = '2027-01-31 00:00:00';

	/**
	 * Returns the HTML of the dismissible notice, or '' when it does not show.
	 *
	 * Shows only to manage_options, on the Dashboard, Plugins and the screens of the two
	 * post types (ADR 0052), inside the window and until the user dismisses it.
	 *
	 * @since 3.7.0
	 *
	 * @param int $now Current Unix time.
	 * @return string
	 */
	public static function notice( int $now ): string {
		if ( ! self::shows_notice( $now ) ) {
			return '';
		}

		return '<div class="notice notice-info is-dismissible radplapag-survey-notice" data-nonce="' . esc_attr( wp_create_nonce( 'radplapag_dismiss_survey' ) ) . '"><p>'
			. esc_html__( 'Radio Player Page: Help set the priorities for 2027. The survey is anonymous.', 'radio-player-page' )
			. ' ' . self::link() . '</p></div>';
	}

	/**
	 * Whether the dismissible notice shows for the current user and screen.
	 *
	 * @since 3.7.0
	 *
	 * @param int $now Current Unix time.
	 * @return bool
	 */
	public static function shows_notice( int $now ): bool {
		return current_user_can( 'manage_options' ) && self::is_own_screen() && self::window( $now )->shows_notice();
	}

	/**
	 * Whether the current screen is one of the plugin's (ADR 0052).
	 *
	 * @return bool
	 */
	private static function is_own_screen(): bool {
		$screen = get_current_screen();

		return null !== $screen
			&& ( in_array( $screen->id, array( 'dashboard', 'plugins' ), true )
				|| in_array( $screen->post_type, array( 'radplapag_station', 'radplapag_program' ), true ) );
	}

	/**
	 * The window for the current user at a given time.
	 *
	 * @param int $now Current Unix time.
	 * @return Survey_Window
	 */
	private static function window( int $now ): Survey_Window {
		$since = get_option( 'radplapag_survey_since' );
		$end   = ( new DateTimeImmutable( self::END, wp_timezone() ) )->getTimestamp();

		return new Survey_Window(
			$now,
			is_numeric( $since ) ? (int) $since : null,
			'1' === get_user_meta( get_current_user_id(), 'radplapag_survey_dismissed', true ),
			$end
		);
	}

	/**
	 * The link to the survey, which opens in a new tab and says so to screen readers.
	 *
	 * @return string
	 */
	private static function link(): string {
		return '<a href="' . esc_url( Survey_Window::URL ) . '" target="_blank" rel="noopener noreferrer">'
			/* translators: Link to an external survey. "Radio Player Page" is the plugin name. */
			. esc_html__( 'Take the Radio Player Page community survey', 'radio-player-page' )
			/* translators: Hidden accessibility text. */
			. '<span class="screen-reader-text"> ' . esc_html__( '(opens in a new tab)', 'radio-player-page' ) . '</span></a>';
	}
}
