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
}
