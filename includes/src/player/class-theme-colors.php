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

	/**
	 * The color of the Play icon on an accent: black or white, whichever has
	 * the higher WCAG contrast with it; black on a tie, as before (ADR 0114).
	 *
	 * @since 3.9.0
	 * @since 3.10.0 Reads the accent with Css_Color::rgb() (ADR 0119).
	 *
	 * @param string $color Accent as a CSS color; its alpha does not count.
	 * @return string '#000000' or '#ffffff'; black for a color it cannot read.
	 */
	public static function icon_for( string $color ): string {
		$rgb = Css_Color::rgb( $color );
		if ( null === $rgb ) {
			return '#000000';
		}
		$linear = array();
		foreach ( $rgb as $channel ) {
			$c        = $channel / 255;
			$linear[] = $c <= 0.04045 ? $c / 12.92 : ( ( $c + 0.055 ) / 1.055 ) ** 2.4;
		}
		$luminance = 0.2126 * $linear[0] + 0.7152 * $linear[1] + 0.0722 * $linear[2];
		// Contrast with black is (L + 0.05) / 0.05 and with white 1.05 / (L + 0.05).
		return ( $luminance + 0.05 ) / 0.05 >= 1.05 / ( $luminance + 0.05 ) ? '#000000' : '#ffffff';
	}
}
