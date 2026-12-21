<?php
/**
 * Tests for the survey notice (ADR 0080).
 *
 * @package radio-player-page
 */

namespace RadioPlayerPage\Tests\Integration\Survey;

use DateTimeImmutable;
use RadioPlayerPage\Survey\Survey_Window;
use RadioPlayerPage\WP\Survey_Notice;
use WP_UnitTestCase;

/**
 * The dismissible notice shows to manage_options, inside the window, on the Dashboard,
 * Plugins and the screens of the two post types, until the user dismisses it.
 */
final class SurveyNoticeTest extends WP_UnitTestCase {

	/**
	 * Start mark of the tests: 2026-12-01 10:00 UTC.
	 */
	const SINCE = 1796119200;

	/**
	 * Inside the window: three days after the mark.
	 */
	const NOW = self::SINCE + 3 * 86400;

	/**
	 * Logs in an administrator on the Dashboard, with the mark set.
	 */
	public function set_up() {
		parent::set_up();

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		set_current_screen( 'dashboard' );
		update_option( 'radplapag_survey_since', self::SINCE, true );
	}

	/**
	 * Leaves the public side, as the bootstrap expects, without the survey script.
	 */
	public function tear_down() {
		wp_dequeue_script( 'radplapag-survey-notice' );
		wp_deregister_script( 'radplapag-survey-notice' );
		set_current_screen( 'front' );

		parent::tear_down();
	}

	/**
	 * The notice is a standard dismissible info notice with a nonce for the dismissal.
	 */
	public function test_is_a_dismissible_info_notice_with_a_nonce() {
		$html = Survey_Notice::notice( self::NOW );

		$this->assertMatchesRegularExpression( '/^<div class="notice notice-info is-dismissible radplapag-survey-notice" data-nonce="([0-9a-f]+)"><p>/', $html );
		preg_match( '/data-nonce="([0-9a-f]+)"/', $html, $nonce );
		$this->assertSame( 1, wp_verify_nonce( $nonce[1], 'radplapag_dismiss_survey' ) );
	}

	/**
	 * The text and the link, which opens the form in a new tab and says so.
	 */
	public function test_has_the_text_and_the_link() {
		$this->assertSame(
			'<div class="notice notice-info is-dismissible radplapag-survey-notice" data-nonce="' . wp_create_nonce( 'radplapag_dismiss_survey' ) . '"><p>'
			. 'Radio Player Page: Help set the priorities for 2027. The survey is anonymous. '
			. '<a href="https://forms.gle/5qgyR9FZkwvSpqAv9" target="_blank" rel="noopener noreferrer">Take the Radio Player Page community survey<span class="screen-reader-text"> (opens in a new tab)</span></a>'
			. '</p></div>',
			Survey_Notice::notice( self::NOW )
		);
	}

	/**
	 * The link goes to the form URL as is, without parameters.
	 */
	public function test_links_to_the_form_without_parameters() {
		$this->assertStringContainsString( 'href="' . Survey_Window::URL . '"', Survey_Notice::notice( self::NOW ) );
		$this->assertStringNotContainsString( '?', Survey_Window::URL );
	}

	/**
	 * It shows on the screens of ADR 0052.
	 *
	 * @dataProvider data_own_screens
	 *
	 * @param string $screen Screen ID.
	 */
	public function test_shows_on_the_plugin_screens( $screen ) {
		set_current_screen( $screen );

		$this->assertNotSame( '', Survey_Notice::notice( self::NOW ) );
	}

	/**
	 * Screens of ADR 0052.
	 *
	 * @return array<string, array{string}>
	 */
	public function data_own_screens() {
		return array(
			'Dashboard'      => array( 'dashboard' ),
			'Plugins'        => array( 'plugins' ),
			'station list'   => array( 'edit-radplapag_station' ),
			'station editor' => array( 'radplapag_station' ),
			'program list'   => array( 'edit-radplapag_program' ),
			'program editor' => array( 'radplapag_program' ),
		);
	}

	/**
	 * It does not show on other screens.
	 *
	 * @dataProvider data_other_screens
	 *
	 * @param string $screen Screen ID.
	 */
	public function test_does_not_show_on_other_screens( $screen ) {
		set_current_screen( $screen );

		$this->assertSame( '', Survey_Notice::notice( self::NOW ) );
	}

	/**
	 * Screens outside ADR 0052.
	 *
	 * @return array<string, array{string}>
	 */
	public function data_other_screens() {
		return array(
			'posts'    => array( 'edit-post' ),
			'post'     => array( 'post' ),
			'settings' => array( 'options-general' ),
		);
	}

	/**
	 * Without manage_options it does not show.
	 */
	public function test_does_not_show_without_manage_options() {
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );

		$this->assertSame( '', Survey_Notice::notice( self::NOW ) );
	}

	/**
	 * Before the 48 hours it does not show.
	 */
	public function test_does_not_show_before_48_hours() {
		$this->assertSame( '', Survey_Notice::notice( self::SINCE + 48 * 3600 - 60 ) );
	}

	/**
	 * On January 31, 2027 at 00:00, site time, it no longer shows; a minute earlier it does.
	 */
	public function test_ends_on_january_31_at_midnight_site_time() {
		update_option( 'timezone_string', 'Asia/Kolkata' );
		$end = ( new DateTimeImmutable( '2027-01-31 00:00:00', wp_timezone() ) )->getTimestamp();

		$this->assertNotSame( '', Survey_Notice::notice( $end - 60 ) );
		$this->assertSame( '', Survey_Notice::notice( $end ) );
	}

	/**
	 * Without the start mark it does not show.
	 */
	public function test_does_not_show_without_the_mark() {
		delete_option( 'radplapag_survey_since' );

		$this->assertSame( '', Survey_Notice::notice( self::NOW ) );
	}

	/**
	 * Once the user dismissed it, it does not show to that user.
	 */
	public function test_does_not_show_once_dismissed() {
		update_user_meta( get_current_user_id(), 'radplapag_survey_dismissed', '1' );

		$this->assertSame( '', Survey_Notice::notice( self::NOW ) );
	}

	/**
	 * The admin_notices callback prints the notice for the current time, through kses.
	 * Kses may reorder the attributes (WP 7.2), so the expected markup goes through it too.
	 */
	public function test_callback_prints_the_notice_for_now() {
		update_option( 'radplapag_survey_since', time() - 3 * 86400, true );

		ob_start();
		radplapag_survey_admin_notice();
		$printed = (string) ob_get_clean();

		$this->assertSame( wp_kses_post( Survey_Notice::notice( time() ) ), $printed );
		// Kses keeps what the dismissal script and the link need, in any order.
		$this->assertStringContainsString( 'data-nonce="', $printed );
		$this->assertStringContainsString( 'href="' . Survey_Window::URL . '"', $printed );
		$this->assertStringContainsString( 'target="_blank"', $printed );
		$this->assertStringContainsString( 'rel="noopener noreferrer"', $printed );
		$this->assertStringContainsString( 'class="screen-reader-text"', $printed );
	}

	/**
	 * Whether the notice shows is what notice() decides.
	 */
	public function test_shows_notice_matches_the_notice() {
		$this->assertTrue( Survey_Notice::shows_notice( self::NOW ) );
		$this->assertFalse( Survey_Notice::shows_notice( self::SINCE ) );
		set_current_screen( 'edit-post' );
		$this->assertFalse( Survey_Notice::shows_notice( self::NOW ) );
	}

	/**
	 * The admin_enqueue_scripts callback enqueues the dismissal script, from the plugin's
	 * admin/js, exactly when the notice shows now.
	 */
	public function test_callback_enqueues_the_script_only_with_the_notice() {
		update_option( 'radplapag_survey_since', time() - 3 * 86400, true );

		radplapag_survey_enqueue_scripts( 'index.php' );

		$this->assertSame( Survey_Notice::shows_notice( time() ), wp_script_is( 'radplapag-survey-notice', 'enqueued' ) );
		if ( wp_script_is( 'radplapag-survey-notice', 'enqueued' ) ) {
			$script = wp_scripts()->registered['radplapag-survey-notice'];
			$this->assertStringEndsWith( '/radio-player-page/admin/js/survey-notice.js', $script->src );
			$this->assertSame( array(), $script->deps );
		}
	}

	/**
	 * Without the notice the script is not enqueued.
	 */
	public function test_callback_does_not_enqueue_the_script_without_the_notice() {
		set_current_screen( 'edit-post' );

		radplapag_survey_enqueue_scripts( 'edit.php' );

		$this->assertFalse( wp_script_is( 'radplapag-survey-notice', 'enqueued' ) );
	}
}
