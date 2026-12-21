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

/**
 * The icon of the Play button on an accent: black or white, whichever
 * contrasts more, black on a tie (Theme_Colors::icon_for(), ADR 0114).
 *
 * @param {string} accent Six-digit hex accent.
 * @return {string} '#000000' or '#ffffff'.
 */
function iconFor( accent ) {
	return contrast( accent, '#000000' ) >= contrast( accent, '#ffffff' )
		? '#000000'
		: '#ffffff';
}

const php = readFileSync(
	join( ROOT, 'includes/src/player/class-theme-colors.php' ),
	'utf8'
);
const accents = [
	...php
		.match( /const ACCENTS = array\(([\s\S]*?)\);/ )[ 1 ]
		.matchAll( /'(\w+)'\s*=>\s*'(#[0-9A-Fa-f]{6})'/g ),
].map( ( [ , name, hex ] ) => [ name, hex ] );

// The card takes the colors of the theme, so the accent has no fixed background
// to check against; the icon on it does (WCAG 1.4.11, ADR 0114). Small text
// contrast (4.5:1) is asked for, as the icon is the only sign of the state.
describe( 'contrast of the player block button', () => {
	it( 'reads the eight accents', () => {
		expect( accents ).toHaveLength( 8 );
	} );

	it( 'measures white on black as 21:1', () => {
		expect( contrast( '#FFFFFF', '#000000' ) ).toBeCloseTo( 21, 5 );
	} );

	it.each( accents )(
		'gives the icon on %s (%s) at least 4.5:1',
		( name, hex ) => {
			expect( contrast( hex, iconFor( hex ) ) ).toBeGreaterThanOrEqual(
				4.5
			);
		}
	);
} );
