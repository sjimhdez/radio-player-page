<?php
/**
 * The accent color of each station color scheme.
 *
 * @package radio-player-page
 * @since 3.8.0
 */

namespace RadioPlayerPage\Player;

defined( 'ABSPATH' ) || exit;

/**
 * Maps a color scheme of Data\Station::THEMES to the primary color the player
 * gives it in player/src/config/theme.ts, so the player block uses the same
 * accent (ADR 0096). tests/js/player-block-accent.test.js keeps both in sync.
 *
 * @since 3.8.0
 */
final class Theme_Colors {

	/**
	 * Color scheme → accent, in the order of Data\Station::THEMES.
	 */
	const ACCENTS = array(
		'neutral' => '#FFFFFF',
		'blue'    => '#009ACE',
		'green'   => '#44D62C',
		'red'     => '#FF0033',
		'orange'  => '#FFAA4D',
		'yellow'  => '#FFE900',
		'purple'  => '#EA27C2',
		'pink'    => '#FF3EB5',
	);

	/**
	 * The accent of a color scheme; an unknown one falls back to neutral, as
	 * the player does.
	 *
	 * @since 3.8.0
	 *
	 * @param string $theme A color scheme, such as 'blue'.
	 * @return string Hex color, such as '#009ACE'.
	 */
	public static function accent( string $theme ): string {
		return self::ACCENTS[ $theme ] ?? self::ACCENTS['neutral'];
	}
}
