/**
 * External dependencies
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve( __dirname, '../..' );

/**
 * Relative luminance of a hex color (WCAG 2.2).
 *
 * @param {string} hex Color such as '#009ACE'.
 * @return {number} Luminance from 0 to 1.
 */
function luminance( hex ) {
	const [ r, g, b ] = [ 1, 3, 5 ].map( ( i ) => {
		const c = parseInt( hex.slice( i, i + 2 ), 16 ) / 255;
		return c <= 0.04045 ? c / 12.92 : ( ( c + 0.055 ) / 1.055 ) ** 2.4;
	} );
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Contrast ratio of two hex colors.
 *
 * @param {string} a First color.
 * @param {string} b Second color.
 * @return {number} Ratio from 1 to 21.
 */
function contrast( a, b ) {
	const [ hi, lo ] = [ luminance( a ), luminance( b ) ].sort(
		( x, y ) => y - x
	);
	return ( hi + 0.05 ) / ( lo + 0.05 );
}

const style = readFileSync(
	join( ROOT, 'blocks/player/src/style.scss' ),
	'utf8'
);
const php = readFileSync(
	join( ROOT, 'includes/src/player/class-theme-colors.php' ),
	'utf8'
);
const background = style.match(
	/^\$radplapag-player-background:\s*(#[0-9A-Fa-f]{6});/m
)?.[ 1 ];
const accents = [
	...php
		.match( /const ACCENTS = array\(([\s\S]*?)\);/ )[ 1 ]
		.matchAll( /'(\w+)'\s*=>\s*'(#[0-9A-Fa-f]{6})'/g ),
].map( ( [ , name, hex ] ) => [ name, hex ] );

// The Play button is the accent on the card background: a non-text contrast
// of at least 3:1 (WCAG 1.4.11) for every color scheme (ADR 0096).
describe( 'contrast of the player block button', () => {
	it( 'reads the default background of the card', () => {
		expect( background ).toMatch( /^#[0-9A-Fa-f]{6}$/ );
	} );

	it( 'reads the eight accents', () => {
		expect( accents ).toHaveLength( 8 );
	} );

	it( 'measures white on black as 21:1', () => {
		expect( contrast( '#FFFFFF', '#000000' ) ).toBeCloseTo( 21, 5 );
	} );

	it.each( accents )( 'gives %s (%s) at least 3:1', ( name, hex ) => {
		expect( contrast( hex, background ) ).toBeGreaterThanOrEqual( 3 );
	} );
} );

const variable = ( name ) =>
	style.match(
		new RegExp( `^\\$${ name }:\\s*(#[0-9A-Fa-f]{3,6});`, 'm' )
	)?.[ 1 ];
const onAir = variable( 'radplapag-player-on-air' );
const text = variable( 'radplapag-player-text' );

// The «On Air» chip is text in the red of the player chip, and the link icon takes
// the text color of the card (ADR 0099).
describe( 'contrast of the player block card design', () => {
	it( 'gives the On Air chip at least 4.5:1', () => {
		expect( onAir ).toMatch( /^#[0-9A-Fa-f]{6}$/ );
		expect( contrast( onAir, background ) ).toBeGreaterThanOrEqual( 4.5 );
	} );

	it( 'gives the link icon at least 3:1', () => {
		const hex = text.length === 4 ? text.replace( /(\w)/g, '$1$1' ) : text;
		expect( contrast( hex, background ) ).toBeGreaterThanOrEqual( 3 );
	} );
} );
