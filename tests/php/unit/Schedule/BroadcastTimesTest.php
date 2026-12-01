<?php
/**
 * Tests for RadioPlayerPage\Schedule\Broadcast_Times.
 *
 * @package radio-player-page
 */

namespace RadioPlayerPage\Tests\Unit\Schedule;

use RadioPlayerPage\Schedule\Broadcast_Times;
use Yoast\PHPUnitPolyfills\TestCases\TestCase;

/**
 * The broadcast times of the programs list block grouped by days, with the
 * `group`, `format_days` and `format_days_separators` vectors of tests/fixtures/broadcast-times-vectors.json
 * that the player also reads.
 */
final class BroadcastTimesTest extends TestCase {

	/**
	 * The shared vectors file.
	 *
	 * @return array<string, mixed>
	 */
	private static function vectors() {
		static $vectors = null;
		if ( null === $vectors ) {
			// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Local fixture.
			$vectors = json_decode( (string) file_get_contents( RADPLAPAG_TESTS_PLUGIN_DIR . '/tests/fixtures/broadcast-times-vectors.json' ), true );
		}

		return $vectors;
	}

	/**
	 * The vectors of one section, by ID.
	 *
	 * @param string $section Section key (group, format_days, format_days_separators, format_time).
	 * @return array<string, array{array<string, mixed>}>
	 */
	private static function vectors_of( $section ) {
		$out = array();
		foreach ( self::vectors()[ $section ] as $vector ) {
			$out[ $vector['id'] ] = array( $vector );
		}

		return $out;
	}

	/**
	 * The slots of a program, as Programs_List_View::build() gives them, become
	 * the groups of the vector.
	 *
	 * @dataProvider data_group
	 *
	 * @param array<string, mixed> $vector Vector.
	 */
	public function test_group( array $vector ) {
		$slots = array();
		foreach ( $vector['slots'] as $slot ) {
			$slots[] = array(
				'day_key'    => $slot['day'],
				'day_label'  => self::vectors()['labels'][ $slot['day'] ],
				'time_range' => $slot['start'] . '-' . $slot['end'],
				'is_live'    => $slot['is_live'],
			);
		}

		$expected = array();
		foreach ( $vector['expected'] as $group ) {
			$expected[] = array(
				'days'       => $group['days'],
				'time_range' => $group['start'] . '-' . $group['end'],
				'is_live'    => $group['is_live'],
			);
		}

		$this->assertSame( $expected, Broadcast_Times::group( $slots ) );
	}

	/**
	 * Group vectors.
	 *
	 * @return array<string, array{array<string, mixed>}>
	 */
	public function data_group() {
		return self::vectors_of( 'group' );
	}

	/**
	 * The days of a group are written with the labels of the vectors file.
	 *
	 * @dataProvider data_format_days
	 *
	 * @param array<string, mixed> $vector Vector.
	 */
	public function test_format_days( array $vector ) {
		$this->assertSame( $vector['expected'], Broadcast_Times::format_days( $vector['days'], self::vectors()['labels'] ) );
	}

	/**
	 * Format days vectors.
	 *
	 * @return array<string, array{array<string, mixed>}>
	 */
	public function data_format_days() {
		return self::vectors_of( 'format_days' );
	}

	/**
	 * The days of a group are written with the translated separators.
	 *
	 * @dataProvider data_format_days_separators
	 *
	 * @param array<string, mixed> $vector Vector.
	 */
	public function test_format_days_separators( array $vector ) {
		$this->assertSame(
			$vector['expected'],
			Broadcast_Times::format_days( $vector['days'], self::vectors()['labels'], '%1$s' . $vector['range'] . '%2$s', '%1$s' . $vector['list'] . '%2$s', '%1$s' . $vector['last'] . '%2$s' )
		);
	}

	/**
	 * Format days with translated separators vectors.
	 *
	 * @return array<string, array{array<string, mixed>}>
	 */
	public function data_format_days_separators() {
		return self::vectors_of( 'format_days_separators' );
	}

	/**
	 * A format that does not take each of its placeholders (%1$s, %2$s and, for the
	 * time, %3$s) exactly once, and nothing else with %, falls back to the default, so a bad translation cannot break sprintf().
	 */
	public function test_format_days_falls_back_to_the_default_separators_on_a_bad_format() {
		$week = array( 'monday', 'tuesday', 'wednesday', 'friday' );
		foreach ( array( '%1$s–%3$s', '%1$s – %2$s %', '%1$s', '%1$s%%%2$s', '%1$s–%2$s–%2$s' ) as $bad ) {
			$this->assertSame( 'Monday to Wednesday and Friday', Broadcast_Times::format_days( $week, self::vectors()['labels'], $bad, $bad, $bad ), $bad );
			$this->assertSame( 'Monday to Wednesday and Friday, 20:00 to 21:00', Broadcast_Times::format_time( 'Monday to Wednesday and Friday', '20:00-21:00', $bad ), $bad );
		}
		$this->assertSame( 'Wednesday〜Monday及Friday', Broadcast_Times::format_days( $week, self::vectors()['labels'], '%2$s〜%1$s', '%1$s、%2$s', '%1$s及%2$s' ) );
		$this->assertSame( 'Monday, 21:00 to 20:00', Broadcast_Times::format_time( 'Monday', '20:00-21:00', '%1$s, %3$s to %2$s' ) );
	}

	/**
	 * The text of a group: its days and its start and end, in the given format.
	 *
	 * @dataProvider data_format_time
	 *
	 * @param array<string, mixed> $vector Vector.
	 */
	public function test_format_time( array $vector ) {
		$this->assertSame( $vector['expected'], Broadcast_Times::format_time( $vector['days'], $vector['time_range'], $vector['format'] ) );
	}

	/**
	 * Format time vectors.
	 *
	 * @return array<string, array{array<string, mixed>}>
	 */
	public function data_format_time() {
		return self::vectors_of( 'format_time' );
	}

	/**
	 * A day without a label shows its key, as in Programs_List_View::build().
	 */
	public function test_format_days_shows_the_key_of_a_day_without_label() {
		$this->assertSame( 'Lunes and tuesday', Broadcast_Times::format_days( array( 'monday', 'tuesday' ), array( 'monday' => 'Lunes' ) ) );
	}

	/**
	 * A day key out of the week goes after Sunday and is never part of a range.
	 */
	public function test_day_key_out_of_the_week_goes_last() {
		$slot = function ( $day_key ) {
			return array(
				'day_key'    => $day_key,
				'time_range' => '08:00-09:00',
				'is_live'    => false,
			);
		};

		$this->assertSame(
			array(
				array(
					'days'       => array( 'friday', 'sunday', 'holiday' ),
					'time_range' => '08:00-09:00',
					'is_live'    => false,
				),
			),
			Broadcast_Times::group( array( $slot( 'holiday' ), $slot( 'sunday' ), $slot( 'friday' ) ) )
		);
		$this->assertSame(
			'Monday, Friday to Sunday and holiday',
			Broadcast_Times::format_days( array( 'friday', 'saturday', 'sunday', 'holiday', 'monday' ), self::vectors()['labels'] )
		);
	}
}
