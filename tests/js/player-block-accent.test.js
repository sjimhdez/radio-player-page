/**
 * External dependencies
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve( __dirname, '../..' );

/**
 * The `primary.main` of each `<name>Palette` in the player theme.
 *
 * @param {string} source Contents of player/src/config/theme.ts.
 * @return {Object<string, string>} Color scheme → hex.
 */
export function playerAccents( source ) {
	const accents = {};
	const pattern =
		/const (\w+)Palette: PaletteOptions = \{[\s\S]*?primary: \{\s*main: '(#[0-9A-Fa-f]{6})'/g;
	for ( const [ , name, main ] of source.matchAll( pattern ) ) {
		accents[ name ] = main.toUpperCase();
	}
	return accents;
}

/**
 * The ACCENTS map of the PHP class.
 *
 * @param {string} source Contents of class-theme-colors.php.
 * @return {Object<string, string>} Color scheme → hex.
 */
export function blockAccents( source ) {
	const body = source.match( /const ACCENTS = array\(([\s\S]*?)\);/ );
	const accents = {};
	if ( ! body ) {
		return accents;
	}
	for ( const [ , name, hex ] of body[ 1 ].matchAll(
		/'(\w+)'\s*=>\s*'(#[0-9A-Fa-f]{6})'/g
	) ) {
		accents[ name ] = hex.toUpperCase();
	}
	return accents;
}

// The player block takes its accent from the station color scheme, as the
// player does (ADR 0096): the PHP map must match the player theme.
describe( 'accent of the player block', () => {
	const player = playerAccents(
		readFileSync( join( ROOT, 'player/src/config/theme.ts' ), 'utf8' )
	);
	const block = blockAccents(
		readFileSync(
			join( ROOT, 'includes/src/player/class-theme-colors.php' ),
			'utf8'
		)
	);

	it( 'reads the eight palettes of the player', () => {
		expect( Object.keys( player ) ).toHaveLength( 8 );
	} );

	it( 'has the same color schemes as the player', () => {
		expect( Object.keys( block ).sort() ).toEqual(
			Object.keys( player ).sort()
		);
	} );

	it.each( Object.entries( player ) )(
		'gives %s the primary color of the player, %s',
		( name, main ) => {
			expect( block[ name ] ).toBe( main );
		}
	);

	it( 'notices a changed color', () => {
		const source = readFileSync(
			join( ROOT, 'includes/src/player/class-theme-colors.php' ),
			'utf8'
		).replace(
			`'pink'    => '${ player.pink }'`,
			"'pink'    => '#000000'"
		);
		expect( blockAccents( source ).pink ).toBe( '#000000' );
	} );
} );
