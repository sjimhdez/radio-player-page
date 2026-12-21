/**
 * External dependencies
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import prettierConfig from '@wordpress/prettier-config';
import { format } from 'prettier';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = resolve( __dirname, '../..' );
// The same Prettier for both: the root's, with the block's config.
const PRETTIER = { ...prettierConfig, parser: 'typescript' };

// The modules of player/src/core copied to blocks/player/src/core (ADR 0097).
const COPIES = [
	'audio/protocol.ts',
	'audio/platform.ts',
	'audio/sources/types.ts',
	'audio/sources/direct.ts',
	'audio/sources/hls.ts',
	'audio/sources/dash.ts',
	'clock/minute-ticker.ts',
	'clock/timezone.ts',
	'media-session/media-session.ts',
	'schedule/week-interval.ts',
	'schedule/program-schedule.ts',
	'schedule/now-playing.ts',
];

// The types those copies import, from player/src/types.
const TYPES = [ 'player.ts' ];

// The declarations of player/src/types/global.ts the copies import: the block
// leaves out the rest, which types the window.RADPLAPAG_* globals (ADR 0096).
const GLOBAL_TYPES = [
	'ScheduleDayKey',
	'ProgramDefinition',
	'ScheduleEntry',
	'Schedule',
];

/**
 * The code of a file as both projects compare it: without comments, which the
 * copies adapt to the block's lint, and formatted with the same Prettier
 * (ADR 0098).
 *
 * @param {string} file Path from the root.
 * @return {Promise<string>} The normalized code.
 */
async function normalized( file ) {
	const source = ts.createSourceFile(
		file,
		readFileSync( join( ROOT, file ), 'utf8' ),
		ts.ScriptTarget.Latest,
		false,
		ts.ScriptKind.TS
	);
	const code = ts
		.createPrinter( { removeComments: true } )
		.printFile( source );

	return format( code, PRETTIER );
}

/**
 * The code of some top-level declarations of a file, by name, normalized as
 * normalized() does.
 *
 * @param {string}   file  Path from the root.
 * @param {string[]} names Names of the declarations.
 * @return {Promise<Record<string, string|null>>} The code of each, or null if missing.
 */
async function declarations( file, names ) {
	const source = ts.createSourceFile(
		file,
		readFileSync( join( ROOT, file ), 'utf8' ),
		ts.ScriptTarget.Latest,
		false,
		ts.ScriptKind.TS
	);
	const printer = ts.createPrinter( { removeComments: true } );
	const found = {};
	for ( const statement of source.statements ) {
		const name = statement.name?.text;
		if ( names.includes( name ) ) {
			found[ name ] = await format(
				printer.printNode( ts.EmitHint.Unspecified, statement, source ),
				PRETTIER
			);
		}
	}

	return Object.fromEntries(
		names.map( ( name ) => [ name, found[ name ] ?? null ] )
	);
}

describe( 'copies of the player core in the player block', () => {
	it.each( [
		...COPIES.map( ( file ) => [ `src/core/${ file }` ] ),
		...TYPES.map( ( file ) => [ `src/types/${ file }` ] ),
	] )( '%s is the same code as in the player', async ( file ) => {
		const copy = `blocks/player/${ file }`;

		expect(
			existsSync( join( ROOT, copy ) ),
			`${ copy } is missing: copy player/${ file } (ADR 0097, 0098)`
		).toBe( true );
		expect(
			await normalized( copy ),
			`${ copy } differs from player/${ file }: copy the change (ADR 0097, 0098)`
		).toBe( await normalized( `player/${ file }` ) );
	} );
} );

/**
 * The reconnection times a controller declares: STALL_MS and RECONNECT_DELAYS_MS.
 *
 * @param {string} file Path from the root.
 * @return {{stall: number, delays: number[]}} The times, in ms.
 */
function reconnectTimes( file ) {
	const code = readFileSync( join( ROOT, file ), 'utf8' );
	const stall = code.match( /export const STALL_MS = (\d+)/ );
	const delays = code.match(
		/export const RECONNECT_DELAYS_MS[^=]*=\s*\[([^\]]*)\]/
	);

	return {
		stall: Number( stall?.[ 1 ] ),
		delays: ( delays?.[ 1 ] ?? '' )
			.split( ',' )
			.map( ( value ) => value.trim() )
			.filter( Boolean )
			.map( Number ),
	};
}

describe( 'types of the player in the player block', () => {
	it( 'src/types/global.ts declares the schedule types as the player', async () => {
		const copy = await declarations(
			'blocks/player/src/types/global.ts',
			GLOBAL_TYPES
		);
		const original = await declarations(
			'player/src/types/global.ts',
			GLOBAL_TYPES
		);

		expect( Object.values( original ) ).not.toContain( null );
		expect(
			copy,
			'blocks/player/src/types/global.ts differs from player/src/types/global.ts: copy the change (ADR 0097, 0098)'
		).toEqual( original );
	} );
} );

describe( 'reconnection of the player block', () => {
	it( 'waits as long as the player (ADR 0061)', () => {
		const player = reconnectTimes(
			'player/src/core/audio/audio-controller.ts'
		);

		expect( player.delays ).toHaveLength( 6 );
		expect(
			reconnectTimes( 'blocks/player/src/controller.ts' ),
			'blocks/player/src/controller.ts reconnects with other times than the player (ADR 0097)'
		).toEqual( player );
	} );
} );
