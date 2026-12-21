/**
 * External dependencies
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve( __dirname, '../..' );
const FILE = 'blocks/player/build/licenses.md';

// Packages the view script of the player block bundles, each with its license (K93).
const PACKAGES = {
	'hls.js': 'Apache-2.0',
	dashjs: 'BSD-3-Clause',
};

describe( 'license file of blocks/player/build', () => {
	it( 'is built next to the view script', () => {
		expect( existsSync( join( ROOT, FILE ) ) ).toBe( true );
	} );

	it.each( Object.entries( PACKAGES ) )(
		'credits %s with its %s license',
		( name, license ) => {
			const text = readFileSync( join( ROOT, FILE ), 'utf8' );
			const installed = JSON.parse(
				readFileSync(
					join(
						ROOT,
						'blocks/player/node_modules',
						name,
						'package.json'
					),
					'utf8'
				)
			).version;
			const section = text
				.split( /^## /m )
				.find( ( part ) => part.startsWith( `${ name } ` ) );

			expect( section ).toBeDefined();
			expect(
				section.startsWith(
					`${ name } - ${ installed } (${ license })`
				)
			).toBe( true );
			// The heading line is followed by the text of the license.
			expect(
				section.split( '\n' ).slice( 1 ).join( '\n' ).trim().length
			).toBeGreaterThan( 200 );
		}
	);
} );
