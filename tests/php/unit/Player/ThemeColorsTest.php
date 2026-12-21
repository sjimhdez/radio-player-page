<?php
/**
 * Tests for RadioPlayerPage\Player\Theme_Colors.
 *
 * @package radio-player-page
 */

namespace RadioPlayerPage\Tests\Unit\Player;

use RadioPlayerPage\Data\Station;
use RadioPlayerPage\Player\Theme_Colors;
use Yoast\PHPUnitPolyfills\TestCases\TestCase;

/**
 * The accent of the player block for each color scheme (ADR 0096). Parity with
 * player/src/config/theme.ts is checked in tests/js/player-block-accent.test.js.
 */
final class ThemeColorsTest extends TestCase {

	/**
	 * The map has exactly the color schemes of a station.
	 */
	public function test_map_covers_every_theme() {
		$this->assertSame( Station::THEMES, array_keys( Theme_Colors::ACCENTS ) );
	}

	/**
	 * Every accent is a six-digit hex color.
	 */
	public function test_accents_are_hex_colors() {
		foreach ( Theme_Colors::ACCENTS as $theme => $accent ) {
			$this->assertMatchesRegularExpression( '/^#[0-9A-F]{6}$/', $accent, $theme );
		}
	}

	/**
	 * A known scheme gives its accent.
	 */
	public function test_accent_of_a_theme() {
		$this->assertSame( '#009ACE', Theme_Colors::accent( 'blue' ) );
		$this->assertSame( '#FFFFFF', Theme_Colors::accent( 'neutral' ) );
	}

	/**
	 * An unknown or empty scheme falls back to neutral, as the player does.
	 */
	public function test_unknown_theme_falls_back_to_neutral() {
		$this->assertSame( '#FFFFFF', Theme_Colors::accent( 'teal' ) );
		$this->assertSame( '#FFFFFF', Theme_Colors::accent( '' ) );
	}

	/**
	 * The icon takes black or white, whichever contrasts more with the accent,
	 * and always at least 4.5:1 (ADR 0114).
	 *
	 * @dataProvider icon_cases
	 *
	 * @param string $accent Accent of the button.
	 * @param string $icon   Expected icon color.
	 */
	public function test_icon_for_an_accent( string $accent, string $icon ) {
		$this->assertSame( $icon, Theme_Colors::icon_for( $accent ) );
		$this->assertGreaterThanOrEqual( 4.5, self::contrast( $accent, $icon ), $accent );
	}

	/**
	 * Every accent of a color scheme, and loose hex colors around the middle.
	 *
	 * @return array<string, array{string, string}>
	 */
	public function icon_cases(): array {
		$cases = array();
		foreach ( Theme_Colors::ACCENTS as $theme => $accent ) {
			$cases[ $theme ] = array( $accent, '#000000' );
		}
		return $cases + array(
			'black'       => array( '#000000', '#ffffff' ),
			'white'       => array( '#ffffff', '#000000' ),
			'gray 77'     => array( '#777777', '#000000' ),
			'gray 80'     => array( '#808080', '#000000' ),
			'dark indigo' => array( '#1a237e', '#ffffff' ),
			'short hex'   => array( '#00f', '#ffffff' ),
		);
	}

	/**
	 * Something that is not a hex color gets the black icon of before.
	 */
	public function test_icon_for_an_unreadable_color_is_black() {
		$this->assertSame( '#000000', Theme_Colors::icon_for( 'rgb(0, 0, 0)' ) );
		$this->assertSame( '#000000', Theme_Colors::icon_for( '' ) );
	}

	/**
	 * WCAG 2.2 contrast ratio of two six-digit hex colors, computed apart from
	 * the class under test.
	 *
	 * @param string $a First color.
	 * @param string $b Second color.
	 * @return float Ratio from 1 to 21.
	 */
	private static function contrast( string $a, string $b ): float {
		$luminance = static function ( string $hex ): float {
			$hex = ltrim( $hex, '#' );
			if ( 3 === strlen( $hex ) ) {
				$hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
			}
			$channels = array_map(
				static function ( string $pair ): float {
					$c = hexdec( $pair ) / 255;
					return $c <= 0.04045 ? $c / 12.92 : ( ( $c + 0.055 ) / 1.055 ) ** 2.4;
				},
				str_split( $hex, 2 )
			);
			return 0.2126 * $channels[0] + 0.7152 * $channels[1] + 0.0722 * $channels[2];
		};
		$l = array( $luminance( $a ), $luminance( $b ) );
		return ( max( $l ) + 0.05 ) / ( min( $l ) + 0.05 );
	}
}
