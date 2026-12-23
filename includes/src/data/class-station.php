<?php
/**
 * Station row built from raw post meta.
 *
 * @package radio-player-page
 * @since 3.5.0
 */

namespace RadioPlayerPage\Data;

defined( 'ABSPATH' ) || exit;

/**
 * The station row of radplapag_get_stations() and the theme, visualizer and static animation whitelists.
 *
 * @since 3.5.0
 */
final class Station {

	/**
	 * Allowed theme colors; the first one is the default.
	 */
	const THEMES = array( 'neutral', 'blue', 'green', 'red', 'orange', 'yellow', 'purple', 'pink' );

	/**
	 * Allowed visualizers; the first one is the default.
	 */
	const VISUALIZERS = array( 'oscilloscope', 'bars', 'particles', 'waterfall', 'amplitude-bars' );

	/**
	 * Allowed static animations; the first one is the default (ADR 0120).
	 *
	 * @since 3.10.0
	 */
	const STATIC_ANIMATIONS = array( 'dots', 'sweep', 'scanner' );

	/**
	 * Allowed static animation colors; the first one is the default (ADR 0120).
	 *
	 * @since 3.10.0
	 */
	const STATIC_ANIMATION_COLORS = array( 'red', 'white', 'green', 'blue', 'yellow', 'purple', 'orange', 'pink' );

	/**
	 * Builds the row of Radplapag_Station_Config::to_array() from raw meta.
	 *
	 * A missing key reads as '', like get_post_meta( ..., true ). The schedule
	 * is decoded only from a non-empty string that gives an array, and is
	 * returned as decoded; theme, visualizer, static animation and its color off
	 * the whitelist fall back to the default; the stream URL is kept only if it is a string; hide_title,
	 * show_song and show_site_link are the meta cast with (bool) (ADR 0054, 0068,
	 * 0085); seo_title and seo_description are the stored string, or '' if it is
	 * not one (ADR 0086).
	 *
	 * @since 3.5.0
	 * @since 3.6.0 Adds show_song (ADR 0068).
	 * @since 3.8.0 Adds seo_title and seo_description (ADR 0086).
	 * @since 3.8.0 Adds show_site_link (ADR 0085).
	 * @since 3.10.0 Adds static_animation and static_animation_color (ADR 0120).
	 *
	 * @param int                  $id    Station post ID.
	 * @param string               $title Station post title.
	 * @param array<string, mixed> $meta  Single meta values by meta key (radplapag_station_*).
	 * @return array{id: int, stream_url: string, player_page: int, station_title: string, hide_title: bool, show_song: bool, show_site_link: bool, seo_title: string, seo_description: string, background_id: int, logo_id: int, intro_audio_id: int, theme_color: string, visualizer: string, static_animation: string, static_animation_color: string, schedule: array<mixed>}
	 */
	public static function row( int $id, string $title, array $meta ): array {
		$schedule_json = $meta['radplapag_station_schedule'] ?? '';
		$schedule      = array();
		if ( is_string( $schedule_json ) && '' !== $schedule_json ) {
			$decoded = json_decode( $schedule_json, true );
			if ( is_array( $decoded ) ) {
				$schedule = $decoded;
			}
		}

		$stream_url      = $meta['radplapag_station_stream_url'] ?? '';
		$seo_title       = $meta['radplapag_station_seo_title'] ?? '';
		$seo_description = $meta['radplapag_station_seo_description'] ?? '';

		return array(
			'id'                     => $id,
			'stream_url'             => is_string( $stream_url ) ? $stream_url : '',
			'player_page'            => self::to_int( $meta, 'radplapag_station_player_page' ),
			'station_title'          => $title,
			'hide_title'             => (bool) ( $meta['radplapag_station_hide_title'] ?? false ),
			'show_song'              => (bool) ( $meta['radplapag_station_show_song'] ?? false ),
			'show_site_link'         => (bool) ( $meta['radplapag_station_show_site_link'] ?? false ),
			'seo_title'              => is_string( $seo_title ) ? $seo_title : '',
			'seo_description'        => is_string( $seo_description ) ? $seo_description : '',
			'background_id'          => self::to_int( $meta, 'radplapag_station_background_id' ),
			'logo_id'                => self::to_int( $meta, 'radplapag_station_logo_id' ),
			'intro_audio_id'         => self::to_int( $meta, 'radplapag_station_intro_audio_id' ),
			'theme_color'            => self::allowed( $meta['radplapag_station_theme_color'] ?? '', self::THEMES ),
			'visualizer'             => self::allowed( $meta['radplapag_station_visualizer'] ?? '', self::VISUALIZERS ),
			'static_animation'       => self::allowed( $meta['radplapag_station_static_animation'] ?? '', self::STATIC_ANIMATIONS ),
			'static_animation_color' => self::allowed( $meta['radplapag_station_static_animation_color'] ?? '', self::STATIC_ANIMATION_COLORS ),
			'schedule'               => $schedule,
		);
	}

	/**
	 * Returns the value if it is a whitelisted string, or the first allowed value.
	 *
	 * @since 3.5.0
	 *
	 * @param mixed         $value   Raw value.
	 * @param array<string> $allowed Whitelist; its first item is the default.
	 * @return string
	 */
	private static function allowed( $value, array $allowed ): string {
		return is_string( $value ) && in_array( $value, $allowed, true ) ? $value : $allowed[0];
	}

	/**
	 * Casts a meta value with (int), as 3.4.2 does; a missing key is 0.
	 *
	 * @since 3.5.0
	 *
	 * @param array<string, mixed> $meta Single meta values by meta key.
	 * @param string               $key  Meta key.
	 * @return int
	 */
	private static function to_int( array $meta, string $key ): int {
		return (int) ( $meta[ $key ] ?? '' );
	}
}
