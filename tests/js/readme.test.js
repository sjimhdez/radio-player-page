/**
 * External dependencies
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Internal dependencies
 */
import {
	checkPluginDir,
	compareWithBaseline,
} from '../../scripts/check-readme.mjs';

const ROOT = resolve( __dirname, '../..' );
const BASELINE = JSON.parse(
	readFileSync( join( __dirname, 'readme-baseline.json' ), 'utf8' )
);

// Guard of the real readme.txt (spec 0032, A7; ADR 0083): the violations of
// scripts/check-readme.mjs are exactly the ones of the baseline, which only
// goes down. A new one is fixed (edit-readme skill); one that no longer
// happens leaves the baseline in the same commit.
describe( 'readme.txt', () => {
	it( 'has exactly the violations of tests/js/readme-baseline.json', () => {
		const { added, gone } = compareWithBaseline(
			checkPluginDir( ROOT ),
			BASELINE
		);
		expect( added, 'new violations: fix them' ).toEqual( [] );
		expect( gone, 'fixed: remove them from the baseline' ).toEqual( [] );
	} );
} );

describe( 'compareWithBaseline', () => {
	const found = [ { id: 'RM-44' }, { id: 'RM-48:radio' } ];

	it( 'lists a violation that is not in the baseline as added', () => {
		expect( compareWithBaseline( found, [ 'RM-44' ] ) ).toEqual( {
			added: [ 'RM-48:radio' ],
			gone: [],
		} );
	} );

	it( 'leaves recommendations out (ADR 0117)', () => {
		expect(
			compareWithBaseline(
				[
					{ id: 'RM-44', severity: 'recommendation' },
					{ id: 'RM-48:radio', severity: 'recommendation' },
				],
				[]
			)
		).toEqual( { added: [], gone: [] } );
	} );

	it( 'lists a baseline entry that no longer happens as gone', () => {
		expect(
			compareWithBaseline( found, [ 'RM-33', 'RM-44', 'RM-48:radio' ] )
		).toEqual( { added: [], gone: [ 'RM-33' ] } );
	} );
} );
