<?php
/**
 * The window.RADPLAPAG_* globals of the clean page.
 *
 * @package radio-player-page
 * @since 3.5.0
 */

namespace RadioPlayerPage\Player;

use DateTimeImmutable;
use RadioPlayerPage\Data\Station;
use stdClass;

defined( 'ABSPATH' ) || exit;

/**
 * Builds RADPLAPAG_CONFIG, RADPLAPAG_PROGRAMS and RADPLAPAG_SCHEDULE as radplapag_output_clean_page() prints them.
 *
 * @since 3.5.0
 */
final class Globals_Builder {

	/**
	 * Program IDs of a schedule, in the order of their first appearance.
	 *
	 * Only numeric IDs above 0 count; days and entries that are not arrays are skipped.
	 *
	 * @since 3.5.0
	 *
	 * @param array<mixed> $schedule Raw station schedule, by day.
	 * @return list<int>
	 */
	public static function program_ids( array $schedule ): array {
		$seen = array();
		foreach ( $schedule as $day_entries ) {
			if ( ! is_array( $day_entries ) ) {
				continue;
			}
			foreach ( $day_entries as $entry ) {
				if ( ! is_array( $entry ) ) {
					continue;
				}
				$pid = isset( $entry['program_id'] ) ? $entry['program_id'] : null;
				if ( null !== $pid && '' !== $pid && is_numeric( $pid ) ) {
					$pid_int = (int) $pid;
					if ( $pid_int > 0 && ! isset( $seen[ $pid_int ] ) ) {
						$seen[ $pid_int ] = true;
					}
				}
			}
		}
		return array_keys( $seen );
	}

	/**
	 * RADPLAPAG_CONFIG for a station.
	 *
	 * An empty station title falls back to the site title, and the title is decoded
	 * (K21: kses stores `&` as `&amp;`); hideTitle is a truthy hide_title (ADR 0054)
	 * and showSong a truthy show_song (ADR 0068). Theme, visualizer, static animation
	 * and its color go through sanitize_key() and the whitelists (ADR 0120); falsy media URLs are null. The offset
	 * is the one of $now in hours, an integer when exact. The zone is the IANA name of
	 * $now, or null when it is a manual offset (`±HH:MM`), so the player can follow
	 * daylight saving time with the page open and keep the offset as a fallback (C9, ADR 0046).
	 * adminDiagnostics is `{ editUrl }` with an edit URL, given only to users who can
	 * manage_options, and null otherwise (ADR 0065). siteLink is `{ url }` with a truthy
	 * show_site_link and a home URL, and null otherwise (ADR 0085).
	 *
	 * @since 3.5.0
	 * @since 3.6.0 Adds adminDiagnostics and $edit_url (ADR 0065).
	 * @since 3.6.0 Adds showSong (ADR 0068).
	 * @since 3.8.0 Adds siteLink and $home_url (ADR 0085).
	 * @since 3.10.0 Adds staticAnimation and staticAnimationColor (ADR 0120).
	 *
	 * @param array<string, mixed> $station      Station row with its stream_url.
	 * @param array<string, mixed> $media        background_url, logo_url and intro_audio_url, each optional.
	 * @param string               $site_title   Site title.
	 * @param DateTimeImmutable    $now          Now, in the site timezone.
	 * @param callable             $sanitize_key sanitize_key().
	 * @param string|null          $edit_url     Edit URL of the station for the error reason, or null.
	 * @param string|null          $home_url     Home URL of the site for the site link, or null.
	 * @return array{streamUrl: mixed, siteTitle: mixed, hideTitle: bool, showSong: bool, siteLink: array{url: string}|null, backgroundImage: mixed, logoImage: mixed, introAudioUrl: mixed, themeColor: string, visualizer: string, staticAnimation: string, staticAnimationColor: string, timezoneOffset: int|float, timezone: string|null, adminDiagnostics: array{editUrl: string}|null}
	 */
	public static function config( array $station, array $media, string $site_title, DateTimeImmutable $now, callable $sanitize_key, ?string $edit_url = null, ?string $home_url = null ): array {
		return array(
			'streamUrl'            => $station['stream_url'],
			'siteTitle'            => self::decode( ! empty( $station['station_title'] ) ? $station['station_title'] : $site_title ),
			'hideTitle'            => ! empty( $station['hide_title'] ),
			'showSong'             => ! empty( $station['show_song'] ),
			'siteLink'             => ! empty( $station['show_site_link'] ) && null !== $home_url
				? array( 'url' => $home_url )
				: null,
			'backgroundImage'      => ! empty( $media['background_url'] ) ? $media['background_url'] : null,
			'logoImage'            => ! empty( $media['logo_url'] ) ? $media['logo_url'] : null,
			'introAudioUrl'        => ! empty( $media['intro_audio_url'] ) ? $media['intro_audio_url'] : null,
			'themeColor'           => self::listed( $station, 'theme_color', Station::THEMES, $sanitize_key ),
			'visualizer'           => self::listed( $station, 'visualizer', Station::VISUALIZERS, $sanitize_key ),
			'staticAnimation'      => self::listed( $station, 'static_animation', Station::STATIC_ANIMATIONS, $sanitize_key ),
			'staticAnimationColor' => self::listed( $station, 'static_animation_color', Station::STATIC_ANIMATION_COLORS, $sanitize_key ),
			'timezoneOffset'   => $now->getOffset() / 3600,
			'timezone'         => self::zone_name( $now ),
			'adminDiagnostics' => null === $edit_url ? null : array( 'editUrl' => $edit_url ),
		);
	}

	/**
	 * RADPLAPAG_PROGRAMS, in the order given.
	 *
	 * Programs without data (missing or draft) are left out; empty descriptions and
	 * logo URLs are null. Names and descriptions are decoded (K21, K43: kses and the
	 * sanitizers store `&` and a glued `<` as entities).
	 *
	 * @since 3.5.0
	 *
	 * @param array<int, array<string, mixed>|null|false> $data_by_id Program data of radplapag_get_program_data(), by post ID.
	 * @return list<array{id: string, name: mixed, description: mixed, extendedDescription: mixed, logoUrl: mixed}>
	 */
	public static function programs( array $data_by_id ): array {
		$programs = array();
		foreach ( $data_by_id as $post_id => $data ) {
			if ( ! $data ) {
				continue;
			}
			$programs[] = array(
				'id'                  => (string) $post_id,
				'name'                => self::decode( $data['name'] ),
				'description'         => '' !== $data['description'] ? self::decode( $data['description'] ) : null,
				'extendedDescription' => '' !== $data['extended_description'] ? self::decode( $data['extended_description'] ) : null,
				'logoUrl'             => $data['logo_url'] ? $data['logo_url'] : null,
			);
		}
		return $programs;
	}

	/**
	 * RADPLAPAG_SCHEDULE, with program IDs as strings.
	 *
	 * Numeric IDs are cast to an integer string; the rest go through
	 * sanitize_text_field(). Entries with an empty ID, start or end are skipped, and
	 * so are days left empty. Without slots the result is an empty array; printable_schedule()
	 * prints it as an object.
	 *
	 * @since 3.5.0
	 *
	 * @param array<mixed> $schedule      Raw station schedule, by day.
	 * @param callable     $sanitize_text sanitize_text_field().
	 * @return array<array-key, list<array{program_id: string, start: mixed, end: mixed, is_rerun: bool}>>
	 */
	public static function schedule( array $schedule, callable $sanitize_text ): array {
		$result = array();
		foreach ( $schedule as $day => $day_programs ) {
			if ( ! is_array( $day_programs ) ) {
				continue;
			}
			$day_entries = array();
			foreach ( $day_programs as $entry ) {
				if ( ! is_array( $entry ) ) {
					continue;
				}
				$program_id = isset( $entry['program_id'] ) ? $entry['program_id'] : '';
				$program_id = is_numeric( $program_id ) ? (string) (int) $program_id : $sanitize_text( $program_id );
				$start      = isset( $entry['start'] ) ? $entry['start'] : '';
				$end        = isset( $entry['end'] ) ? $entry['end'] : '';
				if ( '' === $program_id || empty( $start ) || empty( $end ) ) {
					continue;
				}
				$day_entries[] = array(
					'program_id' => $program_id,
					'start'      => $start,
					'end'        => $end,
					'is_rerun'   => ! empty( $entry['is_rerun'] ),
				);
			}
			if ( ! empty( $day_entries ) ) {
				$result[ $day ] = $day_entries;
			}
		}
		return $result;
	}

	/**
	 * RADPLAPAG_SCHEDULE as it is printed: schedule(), or an empty object without slots.
	 *
	 * wp_json_encode() prints an empty array as [], not the {} of SPEC.md §3 (K17, ADR 0045).
	 *
	 * @since 3.5.0
	 *
	 * @param array<mixed> $schedule      Raw station schedule, by day.
	 * @param callable     $sanitize_text sanitize_text_field().
	 * @return array<array-key, list<array{program_id: string, start: mixed, end: mixed, is_rerun: bool}>>|stdClass
	 */
	public static function printable_schedule( array $schedule, callable $sanitize_text ) {
		$result = self::schedule( $schedule, $sanitize_text );
		return empty( $result ) ? new stdClass() : $result;
	}

	/**
	 * IANA name of the timezone of a time, or null for an offset such as `-03:30`.
	 *
	 * @since 3.5.0
	 * @since 3.8.0 Public, for the player block (RadioPlayerPage\WP\Player_Block).
	 *
	 * @param DateTimeImmutable $now Now, in the site timezone.
	 * @return string|null
	 */
	public static function zone_name( DateTimeImmutable $now ): ?string {
		$name = $now->getTimezone()->getName();
		return in_array( $name[0], array( '+', '-' ), true ) ? null : $name;
	}

	/**
	 * A station key through sanitize_key() if it is on its list, or the first value of the list.
	 *
	 * @since 3.10.0
	 *
	 * @param array<string, mixed> $station      Station row.
	 * @param string               $key          Key of the row.
	 * @param array<string>        $allowed      Whitelist; its first item is the default.
	 * @param callable             $sanitize_key sanitize_key().
	 * @return string
	 */
	private static function listed( array $station, string $key, array $allowed, callable $sanitize_key ): string {
		$value = isset( $station[ $key ] ) ? $sanitize_key( $station[ $key ] ) : $allowed[0];
		return in_array( $value, $allowed, true ) ? $value : $allowed[0];
	}

	/**
	 * Decodes the HTML entities of a string once; other values are returned as they are.
	 *
	 * @since 3.5.0
	 *
	 * @param mixed $value Value printed for the player.
	 * @return mixed
	 */
	private static function decode( $value ) {
		return is_string( $value ) ? html_entity_decode( $value, ENT_QUOTES | ENT_HTML5, 'UTF-8' ) : $value;
	}
}
