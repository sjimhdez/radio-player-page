/**
 * External dependencies
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve( __dirname, '../..' );
const VERSION = JSON.parse(
	readFileSync( join( ROOT, 'player/package.json' ), 'utf8' )
).version;
const FILE = `player/dist/radio-player-page-${ VERSION }-licenses.md`;

// Bundled packages that must be credited, each with its license (K93).
const PACKAGES = {
	'hls.js': 'Apache-2.0',
	dashjs: 'BSD-3-Clause',
	react: 'MIT',
	'react-dom': 'MIT',
	'@mui/material': 'MIT',
};

describe( 'license file of player/dist', () => {
	it( 'is built next to the player assets', () => {
		expect( existsSync( join( ROOT, FILE ) ) ).toBe( true );
	} );

	it.each( Object.entries( PACKAGES ) )(
		'credits %s with its %s license',
		( name, license ) => {
			const text = readFileSync( join( ROOT, FILE ), 'utf8' );
			const installed = JSON.parse(
				readFileSync(
					join( ROOT, 'player/node_modules', name, 'package.json' ),
					'utf8'
				)
			).version;
			const section = text
				.split( /^## /m )
				.find( ( part ) => part.startsWith( `${ name } ` ) );

			expect( section ).toBeDefined();
			expect( section ).toContain( license );
			expect( section.startsWith( `${ name } - ${ installed } (` ) ).toBe(
				true
			);
			// The heading line is followed by the text of the license.
			expect(
				section.split( '\n' ).slice( 1 ).join( '\n' ).trim().length
			).toBeGreaterThan( 200 );
		}
	);
} );
