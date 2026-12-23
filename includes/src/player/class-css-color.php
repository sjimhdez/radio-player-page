<?php
/**
 * A color of the block color panel, as CSS takes it.
 *
 * @package radio-player-page
 * @since 3.10.0
 */

namespace RadioPlayerPage\Player;

defined( 'ABSPATH' ) || exit;

/**
 * Checks the colors the editor saves in the color attributes of the blocks,
 * which go to the style attribute of the wrapper: any CSS color the theme
 * palette can hold, and nothing that could leave the declaration (ADR 0119).
 *
 * @since 3.10.0
 */
final class Css_Color {

	/**
	 * Longest value taken, in bytes; a palette color is far shorter.
	 */
	const MAX_LENGTH = 200;

	/**
	 * Deepest function call taken: the outer one is 0, so a relative color such
	 * as rgb(from var(--x) r g calc(b + 10)) fits.
	 */
	const MAX_DEPTH = 2;

	/**
	 * Functions a color can be; calc() only goes inside one of them.
	 */
	const FUNCTIONS = array( 'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'color-mix', 'var' );

	/**
	 * The named colors of CSS Color 4 (section 6.1) as red, green and blue from
	 * 0 to 255, as the specification lists them.
	 */
	const NAMED = array(
		'aliceblue'            => array( 240, 248, 255 ),
		'antiquewhite'         => array( 250, 235, 215 ),
		'aqua'                 => array( 0, 255, 255 ),
		'aquamarine'           => array( 127, 255, 212 ),
		'azure'                => array( 240, 255, 255 ),
		'beige'                => array( 245, 245, 220 ),
		'bisque'               => array( 255, 228, 196 ),
		'black'                => array( 0, 0, 0 ),
		'blanchedalmond'       => array( 255, 235, 205 ),
		'blue'                 => array( 0, 0, 255 ),
		'blueviolet'           => array( 138, 43, 226 ),
		'brown'                => array( 165, 42, 42 ),
		'burlywood'            => array( 222, 184, 135 ),
		'cadetblue'            => array( 95, 158, 160 ),
		'chartreuse'           => array( 127, 255, 0 ),
		'chocolate'            => array( 210, 105, 30 ),
		'coral'                => array( 255, 127, 80 ),
		'cornflowerblue'       => array( 100, 149, 237 ),
		'cornsilk'             => array( 255, 248, 220 ),
		'crimson'              => array( 220, 20, 60 ),
		'cyan'                 => array( 0, 255, 255 ),
		'darkblue'             => array( 0, 0, 139 ),
		'darkcyan'             => array( 0, 139, 139 ),
		'darkgoldenrod'        => array( 184, 134, 11 ),
		'darkgray'             => array( 169, 169, 169 ),
		'darkgreen'            => array( 0, 100, 0 ),
		'darkgrey'             => array( 169, 169, 169 ),
		'darkkhaki'            => array( 189, 183, 107 ),
		'darkmagenta'          => array( 139, 0, 139 ),
		'darkolivegreen'       => array( 85, 107, 47 ),
		'darkorange'           => array( 255, 140, 0 ),
		'darkorchid'           => array( 153, 50, 204 ),
		'darkred'              => array( 139, 0, 0 ),
		'darksalmon'           => array( 233, 150, 122 ),
		'darkseagreen'         => array( 143, 188, 143 ),
		'darkslateblue'        => array( 72, 61, 139 ),
		'darkslategray'        => array( 47, 79, 79 ),
		'darkslategrey'        => array( 47, 79, 79 ),
		'darkturquoise'        => array( 0, 206, 209 ),
		'darkviolet'           => array( 148, 0, 211 ),
		'deeppink'             => array( 255, 20, 147 ),
		'deepskyblue'          => array( 0, 191, 255 ),
		'dimgray'              => array( 105, 105, 105 ),
		'dimgrey'              => array( 105, 105, 105 ),
		'dodgerblue'           => array( 30, 144, 255 ),
		'firebrick'            => array( 178, 34, 34 ),
		'floralwhite'          => array( 255, 250, 240 ),
		'forestgreen'          => array( 34, 139, 34 ),
		'fuchsia'              => array( 255, 0, 255 ),
		'gainsboro'            => array( 220, 220, 220 ),
		'ghostwhite'           => array( 248, 248, 255 ),
		'gold'                 => array( 255, 215, 0 ),
		'goldenrod'            => array( 218, 165, 32 ),
		'gray'                 => array( 128, 128, 128 ),
		'green'                => array( 0, 128, 0 ),
		'greenyellow'          => array( 173, 255, 47 ),
		'grey'                 => array( 128, 128, 128 ),
		'honeydew'             => array( 240, 255, 240 ),
		'hotpink'              => array( 255, 105, 180 ),
		'indianred'            => array( 205, 92, 92 ),
		'indigo'               => array( 75, 0, 130 ),
		'ivory'                => array( 255, 255, 240 ),
		'khaki'                => array( 240, 230, 140 ),
		'lavender'             => array( 230, 230, 250 ),
		'lavenderblush'        => array( 255, 240, 245 ),
		'lawngreen'            => array( 124, 252, 0 ),
		'lemonchiffon'         => array( 255, 250, 205 ),
		'lightblue'            => array( 173, 216, 230 ),
		'lightcoral'           => array( 240, 128, 128 ),
		'lightcyan'            => array( 224, 255, 255 ),
		'lightgoldenrodyellow' => array( 250, 250, 210 ),
		'lightgray'            => array( 211, 211, 211 ),
		'lightgreen'           => array( 144, 238, 144 ),
		'lightgrey'            => array( 211, 211, 211 ),
		'lightpink'            => array( 255, 182, 193 ),
		'lightsalmon'          => array( 255, 160, 122 ),
		'lightseagreen'        => array( 32, 178, 170 ),
		'lightskyblue'         => array( 135, 206, 250 ),
		'lightslategray'       => array( 119, 136, 153 ),
		'lightslategrey'       => array( 119, 136, 153 ),
		'lightsteelblue'       => array( 176, 196, 222 ),
		'lightyellow'          => array( 255, 255, 224 ),
		'lime'                 => array( 0, 255, 0 ),
		'limegreen'            => array( 50, 205, 50 ),
		'linen'                => array( 250, 240, 230 ),
		'magenta'              => array( 255, 0, 255 ),
		'maroon'               => array( 128, 0, 0 ),
		'mediumaquamarine'     => array( 102, 205, 170 ),
		'mediumblue'           => array( 0, 0, 205 ),
		'mediumorchid'         => array( 186, 85, 211 ),
		'mediumpurple'         => array( 147, 112, 219 ),
		'mediumseagreen'       => array( 60, 179, 113 ),
		'mediumslateblue'      => array( 123, 104, 238 ),
		'mediumspringgreen'    => array( 0, 250, 154 ),
		'mediumturquoise'      => array( 72, 209, 204 ),
		'mediumvioletred'      => array( 199, 21, 133 ),
		'midnightblue'         => array( 25, 25, 112 ),
		'mintcream'            => array( 245, 255, 250 ),
		'mistyrose'            => array( 255, 228, 225 ),
		'moccasin'             => array( 255, 228, 181 ),
		'navajowhite'          => array( 255, 222, 173 ),
		'navy'                 => array( 0, 0, 128 ),
		'oldlace'              => array( 253, 245, 230 ),
		'olive'                => array( 128, 128, 0 ),
		'olivedrab'            => array( 107, 142, 35 ),
		'orange'               => array( 255, 165, 0 ),
		'orangered'            => array( 255, 69, 0 ),
		'orchid'               => array( 218, 112, 214 ),
		'palegoldenrod'        => array( 238, 232, 170 ),
		'palegreen'            => array( 152, 251, 152 ),
		'paleturquoise'        => array( 175, 238, 238 ),
		'palevioletred'        => array( 219, 112, 147 ),
		'papayawhip'           => array( 255, 239, 213 ),
		'peachpuff'            => array( 255, 218, 185 ),
		'peru'                 => array( 205, 133, 63 ),
		'pink'                 => array( 255, 192, 203 ),
		'plum'                 => array( 221, 160, 221 ),
		'powderblue'           => array( 176, 224, 230 ),
		'purple'               => array( 128, 0, 128 ),
		'rebeccapurple'        => array( 102, 51, 153 ),
		'red'                  => array( 255, 0, 0 ),
		'rosybrown'            => array( 188, 143, 143 ),
		'royalblue'            => array( 65, 105, 225 ),
		'saddlebrown'          => array( 139, 69, 19 ),
		'salmon'               => array( 250, 128, 114 ),
		'sandybrown'           => array( 244, 164, 96 ),
		'seagreen'             => array( 46, 139, 87 ),
		'seashell'             => array( 255, 245, 238 ),
		'sienna'               => array( 160, 82, 45 ),
		'silver'               => array( 192, 192, 192 ),
		'skyblue'              => array( 135, 206, 235 ),
		'slateblue'            => array( 106, 90, 205 ),
		'slategray'            => array( 112, 128, 144 ),
		'slategrey'            => array( 112, 128, 144 ),
		'snow'                 => array( 255, 250, 250 ),
		'springgreen'          => array( 0, 255, 127 ),
		'steelblue'            => array( 70, 130, 180 ),
		'tan'                  => array( 210, 180, 140 ),
		'teal'                 => array( 0, 128, 128 ),
		'thistle'              => array( 216, 191, 216 ),
		'tomato'               => array( 255, 99, 71 ),
		'turquoise'            => array( 64, 224, 208 ),
		'violet'               => array( 238, 130, 238 ),
		'wheat'                => array( 245, 222, 179 ),
		'white'                => array( 255, 255, 255 ),
		'whitesmoke'           => array( 245, 245, 245 ),
		'yellow'               => array( 255, 255, 0 ),
		'yellowgreen'          => array( 154, 205, 50 ),
	);

	/**
	 * A safe CSS color, or an empty string.
	 *
	 * Takes hex colors of 3, 4, 6 or 8 digits, the named colors, transparent,
	 * currentcolor and the functions of FUNCTIONS, with only those and calc()
	 * inside. Rejects anything with a character that could end the declaration,
	 * open a block or load a resource.
	 *
	 * @since 3.10.0
	 *
	 * @param string $color A color as the editor saved it.
	 * @return string The color, trimmed and otherwise unchanged; '' if rejected.
	 */
	public static function sanitize( string $color ): string {
		$color = trim( $color );
		if ( '' === $color || strlen( $color ) > self::MAX_LENGTH || preg_match( '/[^A-Za-z0-9_#%.,\s\/+\-()]/', $color ) ) {
			return '';
		}
		return self::is_color( $color, 0 ) ? $color : '';
	}

	/**
	 * Whether one CSS declaration sets a block color variable to a safe color.
	 *
	 * Core drops from the style attribute any declaration with a function other
	 * than var(), calc() and a few more; this lets the chip and accent variables
	 * keep the colors sanitize() takes (ADR 0119). Core tests the declaration
	 * with its var() and calc() calls already removed, so a function left
	 * without arguments counts as one with them.
	 *
	 * @since 3.10.0
	 *
	 * @param string $css One declaration, as safecss_filter_attr() tests it.
	 * @return bool
	 */
	public static function is_block_color_declaration( string $css ): bool {
		if ( ! preg_match( '/^--radplapag-(?:player-accent|(?:player|now-playing|schedule|programs-list)-on-air)\s*:(.*)$/s', trim( $css ), $match ) ) {
			return false;
		}
		return '' !== self::sanitize( (string) preg_replace( '/\(\s*\)/', '(0)', $match[1] ) );
	}

	/**
	 * A color as red, green and blue, for the formats PHP can read alone.
	 *
	 * Reads hex colors of any length, rgb() and rgba() with numbers or
	 * percentages, hsl() and hsla() with the hue in degrees, and the named
	 * colors; the alpha is left out. The rest only the browser can resolve.
	 *
	 * @since 3.10.0
	 *
	 * @param string $color A CSS color.
	 * @return array<int>|null Red, green and blue from 0 to 255, or null.
	 */
	public static function rgb( string $color ): ?array {
		$color = strtolower( trim( $color ) );
		if ( preg_match( '/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/', $color, $match ) ) {
			$digits = strlen( $match[1] ) <= 4 ? (string) preg_replace( '/(.)/', '$1$1', $match[1] ) : $match[1];
			return array_map( 'intval', array_map( 'hexdec', array_slice( str_split( $digits, 2 ), 0, 3 ) ) );
		}
		if ( isset( self::NAMED[ $color ] ) ) {
			return self::NAMED[ $color ];
		}
		$number    = '([+-]?(?:\d+\.?\d*|\.\d+))';
		$separator = '(?:\s*,\s*|\s+)';
		$pattern   = '/^(rgba?|hsla?)\(\s*' . $number . '(%|deg)?' . $separator . $number . '(%)?' . $separator . $number . '(%)?(?:\s*[,\/]\s*[+-]?[\d.]+%?)?\s*\)$/';
		if ( ! preg_match( $pattern, $color, $match ) ) {
			return null;
		}
		// Unmatched units at the end are missing from the match.
		$match += array_fill( 0, 8, '' );
		if ( 'r' === $match[1][0] ) {
			if ( 'deg' === $match[3] ) {
				return null;
			}
			$channels = array();
			foreach ( array( 2, 4, 6 ) as $i ) {
				$value      = '%' === $match[ $i + 1 ] ? (float) $match[ $i ] / 100 * 255 : (float) $match[ $i ];
				$channels[] = (int) round( max( 0, min( 255, $value ) ) );
			}
			return $channels;
		}
		if ( '%' === $match[3] || '%' !== $match[5] || '%' !== $match[7] ) {
			return null;
		}
		return self::hsl_to_rgb( (float) $match[2], (float) $match[4] / 100, (float) $match[6] / 100 );
	}

	/**
	 * Converts HSL to RGB as CSS Color 4 does.
	 *
	 * @param float $hue        Hue in degrees, any angle.
	 * @param float $saturation Saturation from 0 to 1.
	 * @param float $lightness  Lightness from 0 to 1.
	 * @return array<int> Red, green and blue from 0 to 255.
	 */
	private static function hsl_to_rgb( float $hue, float $saturation, float $lightness ): array {
		$hue        = fmod( fmod( $hue, 360 ) + 360, 360 );
		$saturation = max( 0, min( 1, $saturation ) );
		$lightness  = max( 0, min( 1, $lightness ) );
		$amount     = $saturation * min( $lightness, 1 - $lightness );
		$channels   = array();
		foreach ( array( 0, 8, 4 ) as $offset ) {
			$k          = fmod( $offset + $hue / 30, 12 );
			$channels[] = (int) round( 255 * ( $lightness - $amount * max( -1, min( $k - 3, 9 - $k, 1 ) ) ) );
		}
		return $channels;
	}

	/**
	 * Whether a trimmed value is a hex color, a name or a color function.
	 *
	 * @param string $value Value made of allowed characters.
	 * @param int    $depth Nesting depth of the value.
	 * @return bool
	 */
	private static function is_color( string $value, int $depth ): bool {
		$name = strtolower( $value );
		return 1 === preg_match( '/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i', $value )
			|| isset( self::NAMED[ $name ] )
			|| 'transparent' === $name
			|| 'currentcolor' === $name
			|| self::is_function( $value, $depth );
	}

	/**
	 * Whether a value is one call of an allowed function with safe arguments.
	 *
	 * @param string $value Value made of allowed characters.
	 * @param int    $depth Nesting depth of the call.
	 * @return bool
	 */
	private static function is_function( string $value, int $depth ): bool {
		if ( $depth > self::MAX_DEPTH || ! preg_match( '/^([a-z][a-z0-9-]*)\((.*)\)$/is', $value, $match ) ) {
			return false;
		}
		$name    = strtolower( $match[1] );
		$allowed = 0 === $depth ? self::FUNCTIONS : array_merge( self::FUNCTIONS, array( 'calc' ) );
		$args    = trim( $match[2] );
		if ( ! in_array( $name, $allowed, true ) || '' === $args ) {
			return false;
		}
		return 'var' === $name ? self::is_var( $args, $depth ) : self::are_arguments( $args, $depth + 1 );
	}

	/**
	 * Whether the arguments of var() are a custom property and an optional
	 * fallback color.
	 *
	 * @param string $args  Arguments, trimmed.
	 * @param int    $depth Nesting depth of the var() call.
	 * @return bool
	 */
	private static function is_var( string $args, int $depth ): bool {
		if ( ! preg_match( '/^(--[A-Za-z0-9_-]+)\s*(?:,(.*))?$/s', $args, $match ) ) {
			return false;
		}
		return ! isset( $match[2] ) || self::is_color( trim( $match[2] ), $depth + 1 );
	}

	/**
	 * Whether every parenthesis in some arguments belongs to a call of an
	 * allowed function, each one safe in turn.
	 *
	 * @param string $args  Arguments, trimmed.
	 * @param int    $depth Nesting depth of the calls inside.
	 * @return bool
	 */
	private static function are_arguments( string $args, int $depth ): bool {
		$length = strlen( $args );
		for ( $i = 0; $i < $length; $i++ ) {
			if ( ')' === $args[ $i ] ) {
				return false;
			}
			if ( '(' !== $args[ $i ] ) {
				continue;
			}
			if ( ! preg_match( '/[A-Za-z0-9-]+$/', substr( $args, 0, $i ), $name ) ) {
				return false;
			}
			$start = $i - strlen( $name[0] );
			$open  = 0;
			for ( ; $i < $length; $i++ ) {
				$open += '(' === $args[ $i ] ? 1 : ( ')' === $args[ $i ] ? -1 : 0 );
				if ( 0 === $open ) {
					break;
				}
			}
			if ( 0 !== $open || ! self::is_function( substr( $args, $start, $i - $start + 1 ), $depth ) ) {
				return false;
			}
		}
		return true;
	}
}
