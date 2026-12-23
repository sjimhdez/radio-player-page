<?php
/**
 * Tests for RadioPlayerPage\Player\Css_Color.
 *
 * @package radio-player-page
 */

namespace RadioPlayerPage\Tests\Unit\Player;

use RadioPlayerPage\Player\Css_Color;
use Yoast\PHPUnitPolyfills\TestCases\TestCase;

/**
 * The block colors take any color the panel can offer, and nothing that could
 * break out of the style attribute (ADR 0119).
 */
final class CssColorTest extends TestCase {

	/**
	 * A color in a supported format comes back trimmed and otherwise as is.
	 *
	 * @dataProvider valid_colors
	 *
	 * @param string $color A CSS color.
	 */
	public function test_sanitize_keeps_a_valid_color( string $color ) {
		$this->assertSame( trim( $color ), Css_Color::sanitize( $color ) );
	}

	/**
	 * One case of each supported format.
	 *
	 * @return array<string, array{string}>
	 */
	public function valid_colors(): array {
		return array(
			'hex 3'                => array( '#0ef' ),
			'hex 4'                => array( '#fffa' ),
			'hex 6'                => array( '#F44336' ),
			'hex 8'                => array( '#000000bf' ),
			'padded'               => array( "  #000000bf\n" ),
			'rgb commas'           => array( 'rgb(0, 128, 0)' ),
			'rgba commas'          => array( 'rgba(0, 128, 0, 0.5)' ),
			'rgb spaces and slash' => array( 'rgb(0 128 0 / 50%)' ),
			'hsl deg'              => array( 'hsl(120deg 100% 25%)' ),
			'hsla commas'          => array( 'hsla(120, 100%, 25%, .3)' ),
			'hwb'                  => array( 'hwb(194 0% 0%)' ),
			'lab'                  => array( 'lab(52.2345% 40.1645 59.9971)' ),
			'lch'                  => array( 'lch(52.2345% 72.2 56.2)' ),
			'oklab'                => array( 'oklab(59.686% 0.1009 0.1192)' ),
			'oklch'                => array( 'oklch(60% 0.2 30)' ),
			'negative and plus'    => array( 'oklab(0.5 -0.1 +0.1)' ),
			'color'                => array( 'color(display-p3 1 0.5 0)' ),
			'color-mix with var'   => array( 'color-mix(in srgb, var(--wp--preset--color--contrast) 40%, transparent)' ),
			'var'                  => array( 'var(--wp--preset--color--x)' ),
			'var with fallback'    => array( 'var(--x, #fff)' ),
			'var with underscore'  => array( 'var(--my_color)' ),
			'relative with calc'   => array( 'rgb(from var(--x) r g calc(b + 10))' ),
			'name'                 => array( 'rebeccapurple' ),
			'name in upper case'   => array( 'RebeccaPurple' ),
			'transparent'          => array( 'transparent' ),
			'currentcolor'         => array( 'currentColor' ),
			'function upper case'  => array( 'RGB(0, 0, 0)' ),
		);
	}

	/**
	 * Anything else gives an empty string.
	 *
	 * @dataProvider invalid_colors
	 *
	 * @param string $color A value that is not a safe CSS color.
	 */
	public function test_sanitize_rejects_an_invalid_color( string $color ) {
		$this->assertSame( '', Css_Color::sanitize( $color ) );
	}

	/**
	 * Empty, malformed and hostile values.
	 *
	 * @return array<string, array{string}>
	 */
	public function invalid_colors(): array {
		return array(
			'empty'              => array( '' ),
			'blank'              => array( '   ' ),
			'hex 2'              => array( '#12' ),
			'hex 5'              => array( '#12345' ),
			'hex 7'              => array( '#1234567' ),
			'hex not hex'        => array( '#ggg' ),
			'declaration break'  => array( 'red; background:url(x)' ),
			'url'                => array( 'url(x)' ),
			'expression'         => array( 'expression(x)' ),
			'important'          => array( 'rgb(0 0 0) !important' ),
			'unclosed'           => array( 'rgb(0,0,0' ),
			'extra closing'      => array( 'rgb(0,0,0))' ),
			'closing first'      => array( ')rgb(0,0,0(' ),
			'double quote'       => array( 'rgb("0",0,0)' ),
			'single quote'       => array( "var(--x, '')" ),
			'backslash'          => array( 'r\\65 d' ),
			'open brace'         => array( 'red{' ),
			'close brace'        => array( '}red' ),
			'colon'              => array( 'a:red' ),
			'less than'          => array( '<red' ),
			'greater than'       => array( 'red>' ),
			'at'                 => array( '@red' ),
			'attr'               => array( 'attr(x)' ),
			'env'                => array( 'env(x)' ),
			'calc alone'         => array( 'calc(1 + 2)' ),
			'unknown name'       => array( 'reddish' ),
			'two names'          => array( 'red blue' ),
			'text after'         => array( 'rgb(0 0 0) red' ),
			'unknown inner'      => array( 'rgb(attr(x) 0 0)' ),
			'var bad name'       => array( 'var(x)' ),
			'var name with dot'  => array( 'var(--a.b)' ),
			'var bad fallback'   => array( 'var(--x, attr(y))' ),
			'three levels'       => array( 'rgb(from var(--x, rgb(0 0 calc(1 + 1))) r g b)' ),
			'too long'           => array( 'rgb(' . str_repeat( '0 ', 100 ) . ')' ),
			'empty function'     => array( 'rgb()' ),
			'hex in parentheses' => array( '(#fff)' ),
			'comment'            => array( 'rgb(0 0 0) /* x */' ),
			'line break'         => array( "red\n;x" ),
			'image-set'          => array( 'image-set(x)' ),
		);
	}

	/**
	 * The colors the icon of the player button can be chosen for, as red, green
	 * and blue from 0 to 255, without the alpha.
	 *
	 * @dataProvider readable_colors
	 *
	 * @param string     $color A CSS color.
	 * @param array<int> $rgb   Expected red, green and blue.
	 */
	public function test_rgb_reads_a_color( string $color, array $rgb ) {
		$this->assertSame( $rgb, Css_Color::rgb( $color ) );
	}

	/**
	 * Hex colors, rgb(), hsl() and names.
	 *
	 * @return array<string, array{string, array<int>}>
	 */
	public function readable_colors(): array {
		return array(
			'hex 3'             => array( '#0ef', array( 0, 238, 255 ) ),
			'hex 4'             => array( '#fffa', array( 255, 255, 255 ) ),
			'hex 6'             => array( '#F44336', array( 244, 67, 54 ) ),
			'hex 8'             => array( '#000000bf', array( 0, 0, 0 ) ),
			'padded'            => array( ' #000 ', array( 0, 0, 0 ) ),
			'rgb commas'        => array( 'rgb(0, 128, 255)', array( 0, 128, 255 ) ),
			'rgba commas'       => array( 'rgba(0, 128, 255, 0.5)', array( 0, 128, 255 ) ),
			'rgb spaces'        => array( 'rgb(0 128 255 / 50%)', array( 0, 128, 255 ) ),
			'rgb percentages'   => array( 'rgb(100% 50% 0%)', array( 255, 128, 0 ) ),
			'rgb decimals'      => array( 'RGB(12.6 0 0)', array( 13, 0, 0 ) ),
			'rgb clamped'       => array( 'rgb(300 -5 0)', array( 255, 0, 0 ) ),
			'hsl'               => array( 'hsl(240 100% 25%)', array( 0, 0, 128 ) ),
			'hsl deg'           => array( 'hsl(120deg 100% 25%)', array( 0, 128, 0 ) ),
			'hsla commas'       => array( 'hsla(0, 100%, 50%, .3)', array( 255, 0, 0 ) ),
			'hsl negative hue'  => array( 'hsl(-120 100% 50%)', array( 0, 0, 255 ) ),
			'hsl gray'          => array( 'hsl(0 0% 50%)', array( 128, 128, 128 ) ),
			'name'              => array( 'navy', array( 0, 0, 128 ) ),
			'name in uppercase' => array( 'White', array( 255, 255, 255 ) ),
		);
	}

	/**
	 * Colors that only the browser can read, and non-colors, give null.
	 */
	public function test_rgb_gives_null_for_a_color_it_cannot_read() {
		foreach ( array( '', 'oklch(60% 0.2 30)', 'var(--x)', 'color-mix(in srgb, red, blue)', 'transparent', 'currentcolor', 'rgb(0 0)', 'hsl(1turn 50% 50%)', 'rgb(from red r g b)', '#12', 'reddish' ) as $color ) {
			$this->assertNull( Css_Color::rgb( $color ), $color );
		}
	}

	/**
	 * The color declarations of the block wrappers, which core would drop from
	 * the style attribute for their functions (ADR 0119).
	 *
	 * @dataProvider block_declarations
	 *
	 * @param string $css      One declaration, as safecss_filter_attr() tests it.
	 * @param bool   $expected Whether it is a block color.
	 */
	public function test_is_block_color_declaration( string $css, bool $expected ) {
		$this->assertSame( $expected, Css_Color::is_block_color_declaration( $css ) );
	}

	/**
	 * The four chip variables and the accent, and what is not one of them.
	 *
	 * @return array<string, array{string, bool}>
	 */
	public function block_declarations(): array {
		return array(
			'player chip'         => array( '--radplapag-player-on-air:rgb(0 128 0)', true ),
			'now-playing chip'    => array( '--radplapag-now-playing-on-air:hsl(120 100% 25%)', true ),
			'schedule chip'       => array( '--radplapag-schedule-on-air: oklch(60% 0.2 30)', true ),
			'programs-list chip'  => array( '--radplapag-programs-list-on-air:color-mix(in srgb,  40%, red)', true ),
			'accent'              => array( '--radplapag-player-accent:rgba(0, 0, 0, 0.5)', true ),
			'vars removed by core' => array( '--radplapag-player-accent:rgb(  )', true ),
			'icon'                => array( '--radplapag-player-icon:rgb(0 0 0)', false ),
			'url emptied'         => array( '--radplapag-player-accent:url( )', false ),
			'break before paren'  => array( "--radplapag-player-accent:rgb\n(0 0 0)", false ),
			'other block'         => array( '--radplapag-other-on-air:rgb(0 0 0)', false ),
			'other variable'      => array( '--x:rgb(0 0 0)', false ),
			'property'            => array( 'color:rgb(0 0 0)', false ),
			'prefix in the value' => array( 'color:--radplapag-player-accent:rgb(0 0 0)', false ),
			'unsafe value'        => array( '--radplapag-player-accent:url(x)', false ),
			'empty value'         => array( '--radplapag-player-accent:', false ),
			'no colon'            => array( '--radplapag-player-accent', false ),
		);
	}
}
