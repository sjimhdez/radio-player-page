/**
 * Budget of the view script of the player block (ADR 0096): build/view.js, the
 * block's own code and its copies of the player core, without hls.js, dashjs
 * (lazy chunks) or the Interactivity API runtime of core.
 */
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

/** The limits, in bytes: raw and gzip -9 */
const BUDGET = { raw: 16 * 1024, gzip: 6 * 1024 };

const file = new URL( '../build/view.js', import.meta.url );
const code = readFileSync( file );
const size = { raw: code.length, gzip: gzipSync( code, { level: 9 } ).length };

const over = Object.keys( BUDGET ).filter(
	( key ) => size[ key ] > BUDGET[ key ]
);
const report = `build/view.js: ${ size.raw } B (budget ${ BUDGET.raw }), ${ size.gzip } B gzip (budget ${ BUDGET.gzip })`;

if ( over.length > 0 ) {
	// eslint-disable-next-line no-console -- The report of a command-line check.
	console.error( `Over budget: ${ report }` );
	process.exit( 1 );
}
// eslint-disable-next-line no-console -- The report of a command-line check.
console.log( report );
