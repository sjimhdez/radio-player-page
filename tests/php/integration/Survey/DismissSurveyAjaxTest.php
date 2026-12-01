<?php
/**
 * Integration tests for radplapag_ajax_dismiss_survey().
 *
 * @package radio-player-page
 */

namespace RadioPlayerPage\Tests\Integration\Survey;

use RadioPlayerPage\WP\Survey_Notice;
use WPAjaxDieContinueException;
use WPAjaxDieStopException;
use WP_Ajax_UnitTestCase;

/**
 * The radplapag_dismiss_survey AJAX action (ADR 0080): nonce and manage_options before
 * anything, then the user meta, only for the current user.
 */
final class DismissSurveyAjaxTest extends WP_Ajax_UnitTestCase {

	/**
	 * Start mark of the tests: 2026-12-01 10:00 UTC.
	 */
	const SINCE = 1796119200;

	/**
	 * Inside the window: three days after the mark.
	 */
	const NOW = self::SINCE + 3 * 86400;

	/**
	 * Without core's update checks, which admin_init would run.
	 */
	public function set_up() {
		parent::set_up();
		remove_action( 'admin_init', '_maybe_update_core' );
		remove_action( 'admin_init', '_maybe_update_plugins' );
		remove_action( 'admin_init', '_maybe_update_themes' );
		update_option( 'radplapag_survey_since', self::SINCE, true );
	}

	/**
	 * Leaves the public side, as the bootstrap expects.
	 */
	public function tear_down() {
		set_current_screen( 'front' );

		parent::tear_down();
	}

	/**
	 * Calls the action and returns its decoded JSON.
	 *
	 * @return array<string, mixed>
	 */
	private function call() {
		try {
			$this->_handleAjax( 'radplapag_dismiss_survey' );
		} catch ( WPAjaxDieContinueException $e ) {
			unset( $e );
		}
		$this->assertIsString( $this->_last_response );
		return (array) json_decode( $this->_last_response, true );
	}

	/**
	 * Whether the current user dismissed the notice.
	 *
	 * @return mixed
	 */
	private static function dismissed() {
		return get_user_meta( get_current_user_id(), 'radplapag_survey_dismissed', true );
	}

	/**
	 * Without a valid nonce the request dies with -1 and nothing is stored.
	 */
	public function test_without_nonce() {
		$this->_setRole( 'administrator' );
		$_POST['_ajax_nonce'] = 'nope';

		$this->expectException( WPAjaxDieStopException::class );
		$this->expectExceptionMessage( '-1' );
		try {
			$this->_handleAjax( 'radplapag_dismiss_survey' );
		} finally {
			$this->assertSame( '', self::dismissed() );
		}
	}

	/**
	 * Without manage_options the answer is an error and nothing is stored.
	 */
	public function test_without_capability() {
		$this->_setRole( 'editor' );
		$_POST['_ajax_nonce'] = wp_create_nonce( 'radplapag_dismiss_survey' );

		$this->assertSame( array( 'success' => false ), $this->call() );
		$this->assertSame( '', self::dismissed() );
	}

	/**
	 * With nonce and capability it stores the dismissal of the current user.
	 */
	public function test_stores_the_dismissal() {
		$this->_setRole( 'administrator' );
		$_POST['_ajax_nonce'] = wp_create_nonce( 'radplapag_dismiss_survey' );

		$this->assertSame( array( 'success' => true ), $this->call() );
		$this->assertSame( '1', self::dismissed() );
	}

	/**
	 * After the dismissal the notice no longer shows to that user, but still does to
	 * another administrator.
	 */
	public function test_hides_the_notice_only_for_that_user() {
		$this->_setRole( 'administrator' );
		$_POST['_ajax_nonce'] = wp_create_nonce( 'radplapag_dismiss_survey' );
		$this->call();
		set_current_screen( 'dashboard' );

		$this->assertSame( '', Survey_Notice::notice( self::NOW ) );

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		$this->assertNotSame( '', Survey_Notice::notice( self::NOW ) );
	}
}
