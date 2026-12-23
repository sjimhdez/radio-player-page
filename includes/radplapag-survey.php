<?php
/**
 * New year survey: start mark, notice and dismissal (ADR 0080).
 *
 * Temporary: the release after 3.7.0 removes this file.
 *
 * @package radio-player-page
 * @since 3.7.0
 */

defined( 'ABSPATH' ) || exit;

/**
 * Stores the time of the first request with 3.7.0, the start of the survey window.
 *
 * It never overwrites it (add_option()), so it counts from the first request however the
 * site updated (dashboard, automatic update or FTP), and from the first one on a new
 * install. Autoloaded: it runs on every request, and an option outside alloptions would
 * cost a query each time without a persistent object cache.
 *
 * @since 3.7.0
 *
 * @return void
 */
function radplapag_survey_mark_start(): void {
	add_option( 'radplapag_survey_since', time(), '', true );
}

add_action( 'init', 'radplapag_survey_mark_start' );

/**
 * Prints the dismissible survey notice, on the plugin's screens and inside the window.
 *
 * @since 3.7.0
 *
 * @return void
 */
function radplapag_survey_admin_notice(): void {
	echo wp_kses_post( \RadioPlayerPage\WP\Survey_Notice::notice( time() ) );
}

add_action( 'admin_notices', 'radplapag_survey_admin_notice' );

/**
 * Stores that the current user dismissed the survey notice (AJAX, from the notice's X).
 *
 * Checks the radplapag_dismiss_survey nonce and manage_options before storing anything.
 *
 * @since 3.7.0
 *
 * @return void
 */
function radplapag_ajax_dismiss_survey(): void {
	check_ajax_referer( 'radplapag_dismiss_survey' );
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_send_json_error( null, 403 );
	}
	update_user_meta( get_current_user_id(), 'radplapag_survey_dismissed', '1' );
	wp_send_json_success();
}

add_action( 'wp_ajax_radplapag_dismiss_survey', 'radplapag_ajax_dismiss_survey' );

/**
 * Enqueues the script that stores the dismissal, only when the survey notice shows.
 *
 * @since 3.7.0
 *
 * @param string $hook_suffix Current admin page.
 * @return void
 */
function radplapag_survey_enqueue_scripts( $hook_suffix ): void { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.Found -- Signature fixed by admin_enqueue_scripts (SPEC.md §3.4).
	if ( ! \RadioPlayerPage\WP\Survey_Notice::shows_notice( time() ) ) {
		return;
	}
	wp_enqueue_script(
		'radplapag-survey-notice',
		plugins_url( 'admin/js/survey-notice.js', RADPLAPAG_PLUGIN_FILE ),
		array(),
		'3.10.0',
		true
	);
}

add_action( 'admin_enqueue_scripts', 'radplapag_survey_enqueue_scripts' );
