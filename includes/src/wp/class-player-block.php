<?php
/**
 * The data the player block prints for its view script.
 *
 * @package radio-player-page
 * @since 3.8.0
 */

namespace RadioPlayerPage\WP;

use RadioPlayerPage\Player\Globals_Builder;
use RadioPlayerPage\Player\Theme_Colors;
use RadioPlayerPage\Schedule\Now_Playing_Resolver;
use RadioPlayerPage\Schedule\Public_Slots;

defined( 'ABSPATH' ) || exit;

/**
 * Builds the data of a radplapag/player card (ADR 0096). The player block does
 * not use the window.RADPLAPAG_* globals of the player page: render.php prints
 * this in the Interactivity API context of each card.
 *
 * @since 3.8.0
 */
final class Player_Block {

	/**
	 * The data of a station card.
	 *
	 * Only the slots of public programs count (ADR 0045). The radio show on air is
	 * the one at the server time; the view script recalculates it in the browser
	 * with the schedule, `timezone` and `timezoneOffset` (ADR 0046), so a cached
	 * page stays right.
	 *
	 * @since 3.8.0
	 *
	 * @param array<string, mixed> $station Station row of radplapag_get_config().
	 * @return array{streamUrl: string, name: string, logoUrl: string|null, imageId: int, schedule: array<array-key, list<array{program_id: string, start: mixed, end: mixed, is_rerun: bool}>>, programs: list<array{id: string, name: string}>, timezone: string|null, timezoneOffset: int|float, onAir: array{id: string, name: string, isRerun: bool}|null, accent: string, playerPageUrl: string}
	 */
	public static function data( array $station ): array {
		$raw_schedule    = isset( $station['schedule'] ) && is_array( $station['schedule'] ) ? $station['schedule'] : array();
		$public_programs = Program_Repository::public_programs( $raw_schedule );
		$raw_schedule    = Public_Slots::filter( $raw_schedule, array_keys( $public_programs ) );

		$programs = array();
		$by_id    = array();
		foreach ( $public_programs as $program_id => $program ) {
			$name       = self::decode( $program['name'] );
			$programs[] = array(
				'id'   => (string) $program_id,
				'name' => $name,
			);

			$by_id[ $program_id ] = array(
				'name'    => $name,
				'logo_id' => $program['logo_id'],
			);
		}

		$now     = Clock::now();
		$current = Now_Playing_Resolver::resolve( $raw_schedule, $by_id, array(), $now, 0 )['current'];

		$logo_id       = (int) ( $station['logo_id'] ?? 0 );
		$background_id = (int) ( $station['background_id'] ?? 0 );
		$logo_url      = $logo_id > 0 ? wp_get_attachment_image_url( $logo_id, 'full' ) : false;
		$title         = (string) ( $station['station_title'] ?? '' );

		return array(
			'streamUrl'      => (string) ( $station['stream_url'] ?? '' ),
			'name'           => self::decode( '' !== $title ? $title : (string) get_bloginfo( 'name' ) ),
			'logoUrl'        => $logo_url ? $logo_url : null,
			'imageId'        => $logo_id > 0 ? $logo_id : $background_id,
			'schedule'       => Globals_Builder::schedule( $raw_schedule, 'sanitize_text_field' ),
			'programs'       => $programs,
			'timezone'       => Globals_Builder::zone_name( $now ),
			'timezoneOffset' => $now->getOffset() / 3600,
			'onAir'          => null === $current ? null : array(
				'id'      => $current['id'],
				'name'    => $current['name'],
				'isRerun' => $current['is_rerun'],
			),
			'accent'         => Theme_Colors::accent( (string) ( $station['theme_color'] ?? '' ) ),
			'playerPageUrl'  => Player_Page::url( (int) ( $station['player_page'] ?? 0 ) ),
		);
	}

	/**
	 * Decodes the HTML entities of a stored title once (K21, K43).
	 *
	 * @since 3.8.0
	 *
	 * @param string $value Stored title.
	 * @return string
	 */
	private static function decode( string $value ): string {
		return html_entity_decode( $value, ENT_QUOTES | ENT_HTML5, 'UTF-8' );
	}
}
