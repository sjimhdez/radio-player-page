<?php
/**
 * Tests for RadioPlayerPage\Survey\Survey_Window.
 *
 * @package radio-player-page
 */

namespace RadioPlayerPage\Tests\Unit\Survey;

use DateTimeImmutable;
use DateTimeZone;
use RadioPlayerPage\Survey\Survey_Window;
use Yoast\PHPUnitPolyfills\TestCases\TestCase;

/**
 * When the survey notice shows (ADR 0080): from 48 hours after the start mark until the
 * end of the window, while not dismissed.
 */
final class SurveyWindowTest extends TestCase {

	/**
	 * Start mark of the tests: 2026-12-01 10:00 UTC.
	 */
	const SINCE = 1796119200;

	/**
	 * End of the window of the tests: 2027-01-31 00:00 in Asia/Kolkata (UTC+5:30).
	 *
	 * @return int
	 */
	private static function end(): int {
		return ( new DateTimeImmutable( '2027-01-31 00:00:00', new DateTimeZone( 'Asia/Kolkata' ) ) )->getTimestamp();
	}

	/**
	 * Without a start mark nothing shows.
	 */
	public function test_shows_nothing_without_a_start_mark() {
		$window = new Survey_Window( self::SINCE + 3 * 86400, null, false, self::end() );

		$this->assertFalse( $window->shows_notice() );
	}

	/**
	 * One minute before the 48 hours it does not show.
	 */
	public function test_shows_nothing_at_47_hours_59_minutes() {
		$window = new Survey_Window( self::SINCE + 48 * 3600 - 60, self::SINCE, false, self::end() );

		$this->assertFalse( $window->shows_notice() );
	}

	/**
	 * At exactly 48 hours it shows.
	 */
	public function test_shows_at_48_hours() {
		$window = new Survey_Window( self::SINCE + 48 * 3600, self::SINCE, false, self::end() );

		$this->assertTrue( $window->shows_notice() );
	}

	/**
	 * On January 30 at 23:59, site time, it still shows.
	 */
	public function test_shows_on_january_30_at_23_59() {
		$window = new Survey_Window( self::end() - 60, self::SINCE, false, self::end() );

		$this->assertTrue( $window->shows_notice() );
	}

	/**
	 * On January 31 at 00:00, site time, it no longer shows.
	 */
	public function test_shows_nothing_on_january_31_at_00_00() {
		$window = new Survey_Window( self::end(), self::SINCE, false, self::end() );

		$this->assertFalse( $window->shows_notice() );
	}

	/**
	 * A start mark later than now (a clock moved back) shows nothing.
	 */
	public function test_shows_nothing_with_a_start_mark_in_the_future() {
		$window = new Survey_Window( self::SINCE, self::SINCE + 3600, false, self::end() );

		$this->assertFalse( $window->shows_notice() );
	}

	/**
	 * Once dismissed, it does not show.
	 */
	public function test_dismissed_hides_the_notice() {
		$window = new Survey_Window( self::SINCE + 48 * 3600, self::SINCE, true, self::end() );

		$this->assertFalse( $window->shows_notice() );
	}

	/**
	 * The survey URL has no query string or fragment.
	 */
	public function test_url_has_no_parameters() {
		$this->assertSame( 'https://forms.gle/5qgyR9FZkwvSpqAv9', Survey_Window::URL );
	}
}
