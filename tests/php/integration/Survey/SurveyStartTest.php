<?php
/**
 * Tests for the start mark of the new year survey (ADR 0080).
 *
 * @package radio-player-page
 */

namespace RadioPlayerPage\Tests\Integration\Survey;

use WP_UnitTestCase;

/**
 * The start mark stores the first request with 3.7.0 once, autoloaded so a later
 * request pays no query, and a later request never overwrites it.
 */
final class SurveyStartTest extends WP_UnitTestCase {

	/**
	 * Starts each test without the mark.
	 */
	public function set_up() {
		parent::set_up();

		delete_option( 'radplapag_survey_since' );
	}

	/**
	 * Without a mark, it stores the current time.
	 */
	public function test_stores_the_current_time() {
		$before = time();

		radplapag_survey_mark_start();

		$since = (int) get_option( 'radplapag_survey_since' );
		$this->assertGreaterThanOrEqual( $before, $since );
		$this->assertLessThanOrEqual( time(), $since );
	}

	/**
	 * The mark is autoloaded.
	 */
	public function test_is_autoloaded() {
		radplapag_survey_mark_start();
		wp_cache_delete( 'alloptions', 'options' );

		$this->assertArrayHasKey( 'radplapag_survey_since', wp_load_alloptions() );
	}

	/**
	 * Once stored, a later request (front included) makes no database query.
	 */
	public function test_a_later_request_makes_no_query() {
		global $wpdb;
		radplapag_survey_mark_start();
		wp_cache_flush();
		wp_load_alloptions();
		$queries = $wpdb->num_queries;

		radplapag_survey_mark_start();

		$this->assertSame( $queries, $wpdb->num_queries );
	}

	/**
	 * A later request does not overwrite the mark.
	 */
	public function test_does_not_overwrite_the_mark() {
		add_option( 'radplapag_survey_since', 1796119200 );

		radplapag_survey_mark_start();

		$this->assertSame( 1796119200, (int) get_option( 'radplapag_survey_since' ) );
	}
}
