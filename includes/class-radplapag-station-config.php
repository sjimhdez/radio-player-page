<?php
/**
 * Station configuration value object built from a radplapag_station post.
 *
 * @package radio-player-page
 * @since 3.3.0
 */

defined( 'ABSPATH' ) || exit;

/**
 * Represents one published station for use in radplapag_get_stations() output.
 *
 * @since 3.3.0
 */
class Radplapag_Station_Config {

	/**
	 * Station post object.
	 *
	 * @var WP_Post
	 */
	private WP_Post $post;

	/**
	 * Creates an instance from a station post.
	 *
	 * @since 3.3.0
	 * @param WP_Post $post Post object (radplapag_station).
	 */
	private function __construct( WP_Post $post ) {
		$this->post = $post;
	}

	/**
	 * Builds a config object from a post, or null if invalid.
	 *
	 * @since 3.3.0
	 * @param WP_Post|null $post Post object.
	 * @return Radplapag_Station_Config|null
	 */
	public static function from_post( $post ): ?Radplapag_Station_Config {
		if ( ! $post instanceof WP_Post || 'radplapag_station' !== $post->post_type ) {
			return null;
		}
		return new self( $post );
	}

	/**
	 * Returns the station row as an associative array (legacy shape for blocks and player).
	 *
	 * @since 3.3.0
	 * @since 3.5.0 Delegates to RadioPlayerPage\WP\Station_Repository::row(); adds hide_title (ADR 0054).
	 * @since 3.6.0 Adds show_song (ADR 0068).
	 * @since 3.8.0 Adds seo_title and seo_description (ADR 0086).
	 * @since 3.8.0 Adds show_site_link (ADR 0085).
	 * @since 3.10.0 Adds static_animation and static_animation_color (ADR 0120).
	 * @return array Keys: id, stream_url, player_page, station_title, hide_title, show_song, show_site_link, seo_title, seo_description, background_id, logo_id, intro_audio_id, theme_color, visualizer, static_animation, static_animation_color, schedule.
	 */
	public function to_array(): array {
		return \RadioPlayerPage\WP\Station_Repository::row( $this->post );
	}
}
