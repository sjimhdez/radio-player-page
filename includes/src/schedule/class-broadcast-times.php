<?php
/**
 * The broadcast times of a program grouped by days.
 *
 * @package radio-player-page
 * @since 3.7.0
 */

namespace RadioPlayerPage\Schedule;

defined( 'ABSPATH' ) || exit;

/**
 * Groups the slots of a program of the programs list block by start and end,
 * and writes the days of each group.
 *
 * Mirrors player/src/core/schedule/broadcast-times.ts; both pass the `group`
 * and `format_days` vectors of tests/fixtures/broadcast-times-vectors.json,
 * and this class also the `format_time` ones.
 *
 * @since 3.7.0
 */
final class Broadcast_Times {

	/**
	 * The shortest run of consecutive days written as a range.
	 */
	const MIN_RANGE_DAYS = 3;

	/**
	 * Default sprintf format of a range of days.
	 */
	const RANGE_FORMAT = '%1$s to %2$s';

	/**
	 * Default sprintf format of a list of days.
	 */
	const LIST_FORMAT = '%1$s, %2$s';

	/**
	 * Default sprintf format of a list of days before its last part.
	 */
	const LAST_FORMAT = '%1$s and %2$s';

	/**
	 * Default sprintf format of a group: its days, start and end.
	 */
	const TIME_FORMAT = '%1$s, %2$s to %3$s';

	/**
	 * Returns the slots of one program grouped by start and end.
	 *
	 * The days of each group go Monday to Sunday, and the groups are sorted by
	 * their first day and then by start. A group is live when any of its slots
	 * is. A slot stored twice on the same day shows the day once.
	 *
	 * @since 3.7.0
	 *
	 * @param array<array{day_key: string, time_range: string, is_live: bool}> $slots Slots, as Programs_List_View::build() gives them.
	 * @return list<array{days: list<string>, time_range: string, is_live: bool}>
	 */
	public static function group( array $slots ): array {
		/**
		 * Time range => group.
		 *
		 * @var array<string, array{days: list<string>, time_range: string, is_live: bool}> $groups
		 */
		$groups = array();
		foreach ( $slots as $slot ) {
			$time_range = $slot['time_range'];
			if ( ! isset( $groups[ $time_range ] ) ) {
				$groups[ $time_range ] = array(
					'days'       => array( $slot['day_key'] ),
					'time_range' => $time_range,
					'is_live'    => $slot['is_live'],
				);
				continue;
			}
			if ( ! in_array( $slot['day_key'], $groups[ $time_range ]['days'], true ) ) {
				$groups[ $time_range ]['days'][] = $slot['day_key'];
			}
			$groups[ $time_range ]['is_live'] = $groups[ $time_range ]['is_live'] || $slot['is_live'];
		}

		$out = array();
		foreach ( $groups as $group ) {
			usort( $group['days'], array( self::class, 'compare_days' ) );
			$out[] = $group;
		}

		usort(
			$out,
			function ( $a, $b ) {
				$by_first_day = self::compare_days( $a['days'][0], $b['days'][0] );
				if ( 0 !== $by_first_day ) {
					return $by_first_day;
				}
				return Time::to_minutes( substr( $a['time_range'], 0, 5 ) ) - Time::to_minutes( substr( $b['time_range'], 0, 5 ) );
			}
		);

		return $out;
	}

	/**
	 * Returns the days of a group as text.
	 *
	 * The days go Monday to Sunday, whatever their order. Each run of 3 or more
	 * consecutive days is written as a range ("first to last" in English) and
	 * shorter runs day by day, all in a list (joined by ", " and by " and "
	 * before the last part in English). Sunday and Monday are not consecutive.
	 * A day without a label shows its key. A format that does not take %1$s and
	 * %2$s once each, and no other %, falls back to the default, so a bad
	 * translation cannot break sprintf().
	 *
	 * @since 3.7.0
	 *
	 * @param string[]              $day_keys     Day keys of the group.
	 * @param array<string, string> $day_labels   Day key => label.
	 * @param string                $range_format sprintf format of a range: 1: first day, 2: last day.
	 * @param string                $list_format  sprintf format of the list: 1: the days so far, 2: the next day or range.
	 * @param string                $last_format  sprintf format of the list before its last part: 1: the days so far, 2: the last day or range.
	 * @return string
	 */
	public static function format_days( array $day_keys, array $day_labels, string $range_format = self::RANGE_FORMAT, string $list_format = self::LIST_FORMAT, string $last_format = self::LAST_FORMAT ): string {
		$range_format = self::is_format( $range_format, 2 ) ? $range_format : self::RANGE_FORMAT;
		$list_format  = self::is_format( $list_format, 2 ) ? $list_format : self::LIST_FORMAT;
		$last_format  = self::is_format( $last_format, 2 ) ? $last_format : self::LAST_FORMAT;
		usort( $day_keys, array( self::class, 'compare_days' ) );

		$runs     = array();
		$previous = null;
		foreach ( $day_keys as $day_key ) {
			$position = array_search( $day_key, Week::KEYS, true );
			if ( false !== $position && null !== $previous && $previous + 1 === $position ) {
				$runs[ count( $runs ) - 1 ][] = $day_key;
			} else {
				$runs[] = array( $day_key );
			}
			$previous = false === $position ? null : $position;
		}

		$parts = array();
		foreach ( $runs as $run ) {
			if ( count( $run ) >= self::MIN_RANGE_DAYS ) {
				$parts[] = sprintf( $range_format, self::label( $run[0], $day_labels ), self::label( $run[ count( $run ) - 1 ], $day_labels ) );
				continue;
			}
			foreach ( $run as $day_key ) {
				$parts[] = self::label( $day_key, $day_labels );
			}
		}

		$text = array_shift( $parts ) ?? '';
		$last = count( $parts ) - 1;
		foreach ( $parts as $index => $part ) {
			$text = sprintf( $index === $last ? $last_format : $list_format, $text, $part );
		}

		return $text;
	}

	/**
	 * Returns the text of a group: its days, already written, and its start and
	 * end ("days, start to end" in English). A format that does not take %1$s,
	 * %2$s and %3$s once each, and no other %, falls back to the default.
	 *
	 * @since 3.7.0
	 *
	 * @param string $days       Days of the group, as format_days() writes them.
	 * @param string $time_range Time range, start-end in HH:MM.
	 * @param string $format     sprintf format: 1: days, 2: start, 3: end.
	 * @return string
	 */
	public static function format_time( string $days, string $time_range, string $format = self::TIME_FORMAT ): string {
		$format = self::is_format( $format, 3 ) ? $format : self::TIME_FORMAT;
		$times  = explode( '-', $time_range, 2 );

		return sprintf( $format, $days, $times[0], $times[1] ?? '' );
	}

	/**
	 * Compares two day keys by their place in the week; a key out of the week
	 * goes after Sunday.
	 *
	 * @param string $a Day key.
	 * @param string $b Day key.
	 * @return int
	 */
	private static function compare_days( string $a, string $b ): int {
		$positions = array_flip( Week::KEYS );

		return ( $positions[ $a ] ?? 7 ) - ( $positions[ $b ] ?? 7 );
	}

	/**
	 * Whether a sprintf format takes each of %1$s to %<count>$s once and no other %.
	 *
	 * @param string $format Format.
	 * @param int    $count  Number of placeholders.
	 * @return bool
	 */
	private static function is_format( string $format, int $count ): bool {
		$placeholders = array();
		for ( $n = 1; $n <= $count; $n++ ) {
			$placeholders[] = '%' . $n . '$s';
			if ( 1 !== substr_count( $format, '%' . $n . '$s' ) ) {
				return false;
			}
		}

		return false === strpos( str_replace( $placeholders, '', $format ), '%' );
	}

	/**
	 * Returns the label of a day, or its key without one.
	 *
	 * @param string                $day_key    Day key.
	 * @param array<string, string> $day_labels Day key => label.
	 * @return string
	 */
	private static function label( string $day_key, array $day_labels ): string {
		return $day_labels[ $day_key ] ?? $day_key;
	}
}
