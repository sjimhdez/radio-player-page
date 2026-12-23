import { expect, test } from './fixtures';
import {
	restoreServerTimezone,
	serverOffsetFor,
	setServerOffset,
} from './support/server-clock';
import { wpCli } from './support/wp-cli';

/**
 * The server clock helper of ADR 0121: the offset that puts the station at a
 * chosen time of its week, and the site taking offsets beyond ±14 hours.
 */

const WEEK_MINUTES = 7 * 1440;

/**
 * Minutes since Monday 00:00 of `date` read as UTC.
 *
 * @param date Instant.
 */
function weekMinutesUtc( date: Date ): number {
	return (
		( ( date.getUTCDay() + 6 ) % 7 ) * 1440 +
		date.getUTCHours() * 60 +
		date.getUTCMinutes()
	);
}

/**
 * Minutes between two times of the week, the short way round.
 *
 * @param a Minutes since Monday 00:00.
 * @param b Minutes since Monday 00:00.
 */
function weekGap( a: number, b: number ): number {
	const diff = ( ( ( a - b ) % WEEK_MINUTES ) + WEEK_MINUTES ) % WEEK_MINUTES;
	return Math.min( diff, WEEK_MINUTES - diff );
}

test.describe( 'server clock: offset', () => {
	test( 'reaches the chosen station time in quarter hours', () => {
		// Saturday 12:55:49 UTC → Monday 06:30: 41 h 34 min, rounded down.
		expect(
			serverOffsetFor(
				'monday',
				'06:30',
				new Date( '2026-12-19T12:55:49Z' )
			)
		).toBe( 41.5 );
		// Monday 00:00 UTC (2024-01-01).
		const monday = new Date( '2024-01-01T00:00:00Z' );
		expect( serverOffsetFor( 'monday', '06:00', monday ) ).toBe( 6 );
		expect( serverOffsetFor( 'monday', '00:00', monday ) ).toBe( 0 );
		// Across the end of the week, backwards.
		expect( serverOffsetFor( 'sunday', '12:00', monday ) ).toBe( -12 );
		// Half a week away stays forwards, at the limit.
		expect( serverOffsetFor( 'thursday', '12:00', monday ) ).toBe( 84 );
		expect( serverOffsetFor( 'thursday', '12:15', monday ) ).toBe( -83.75 );
	} );

	test( 'stays within ±84 hours and 7.5 minutes of the target all week', () => {
		const start = Date.parse( '2024-01-01T00:00:00Z' );
		// Steps of 7 minutes and 37 seconds: the seconds count too.
		for ( let minute = 0; minute < WEEK_MINUTES; minute += 7 + 37 / 60 ) {
			const now = new Date( start + minute * 60_000 );
			const offset = serverOffsetFor( 'wednesday', '00:35', now );
			expect( offset * 4 ).toBe( Math.round( offset * 4 ) );
			expect( Math.abs( offset ) ).toBeLessThanOrEqual( 84 );
			expect(
				weekGap( minute + offset * 60, 2 * 1440 + 35 )
			).toBeLessThanOrEqual( 7.5 + 1e-6 );
		}
	} );
} );

test.describe( 'server clock: site', () => {
	test.skip(
		( { browserName } ) => browserName !== 'chromium',
		'No browser involved: one project is enough'
	);
	test.afterAll( restoreServerTimezone );

	for ( const offset of [ 83.75, -83.75 ] ) {
		test( `takes a gmt_offset of ${ offset } hours`, () => {
			setServerOffset( offset );
			const [ day, time ] = wpCli(
				'eval',
				'echo current_time( "N H:i" );'
			).split( ' ' );
			const [ hours, minutes ] = time.split( ':' ).map( Number );
			const station = ( Number( day ) - 1 ) * 1440 + hours * 60 + minutes;
			const expected = weekMinutesUtc(
				new Date( Date.now() + offset * 3_600_000 )
			);
			expect( weekGap( station, expected ) ).toBeLessThanOrEqual( 1 );
		} );
	}
} );
