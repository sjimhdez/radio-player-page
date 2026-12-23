/**
 * Server clock for the e2e site (ADR 0121). The blocks read the time on the
 * server, so `page.clock` cannot move it: a describe sets a fixed gmt_offset
 * in beforeAll that puts the station at a chosen time of its week, and goes
 * back to the seeded timezone in afterAll.
 */

import type { StationDay } from './clock';
import { wpCli } from './wp-cli';

const DAYS: StationDay[] = [
	'monday',
	'tuesday',
	'wednesday',
	'thursday',
	'friday',
	'saturday',
	'sunday',
];

const WEEK_MINUTES = 7 * 1440;

/** The timezone of tests/e2e/fixtures/seed-e2e.php (C9). */
const SEEDED_TIMEZONE = 'Asia/Kolkata';

/**
 * The gmt_offset, in hours, that puts the station at `day` `time` at the
 * instant `now`. Half a week either way reaches any time, and PHP takes
 * offsets beyond ±14 hours. Rounded to quarter hours, because
 * wp_timezone_string() truncates the minutes of other fractions: the station
 * lands within 7.5 minutes of the target.
 *
 * @param day  Station day.
 * @param time Station time, `HH:MM`.
 * @param now  The instant the offset applies to.
 */
export function serverOffsetFor(
	day: StationDay,
	time: string,
	now: Date
): number {
	const [ hours, minutes ] = time.split( ':' ).map( Number );
	const target = DAYS.indexOf( day ) * 1440 + hours * 60 + minutes;
	const utc =
		( ( now.getUTCDay() + 6 ) % 7 ) * 1440 +
		now.getUTCHours() * 60 +
		now.getUTCMinutes() +
		now.getUTCSeconds() / 60;
	let diff =
		( ( ( target - utc ) % WEEK_MINUTES ) + WEEK_MINUTES ) % WEEK_MINUTES;
	if ( diff > WEEK_MINUTES / 2 ) {
		diff -= WEEK_MINUTES;
	}
	return Math.round( diff / 15 ) / 4;
}

/**
 * Switches the site to a fixed offset from UTC, without a named timezone.
 *
 * @param hours Offset in hours.
 */
export function setServerOffset( hours: number ) {
	wpCli( 'option', 'update', 'timezone_string', '' );
	wpCli( 'option', 'update', 'gmt_offset', String( hours ) );
}

/**
 * Puts the station at `day` `time`, by the server clock, from now on. Pick a
 * time with a margin inside the slot: the station lands within 7.5 minutes.
 *
 * @param day  Station day.
 * @param time Station time, `HH:MM`.
 */
export function setServerStationTime( day: StationDay, time: string ) {
	setServerOffset( serverOffsetFor( day, time, new Date() ) );
}

/**
 * Goes back to the seeded timezone, and to the default offset, so a later
 * empty `timezone_string` does not inherit the forced one.
 */
export function restoreServerTimezone() {
	wpCli( 'option', 'update', 'timezone_string', SEEDED_TIMEZONE );
	// `wp option update` fails when the value is already 0.
	wpCli( 'eval', 'update_option( "gmt_offset", 0 );' );
}
