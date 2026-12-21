/**
 * Station clock for the e2e site: tests/e2e/fixtures/seed-e2e.php sets the
 * timezone to `Asia/Kolkata`, a fixed UTC+5:30 with no DST (C9).
 */

import type { Page } from '@playwright/test';

/** Station offset from UTC, in hours. */
export const STATION_OFFSET_HOURS = 5.5;

/** Day of the station week. */
export type StationDay =
	| 'monday'
	| 'tuesday'
	| 'wednesday'
	| 'thursday'
	| 'friday'
	| 'saturday'
	| 'sunday';

const DAYS: StationDay[] = [
	'monday',
	'tuesday',
	'wednesday',
	'thursday',
	'friday',
	'saturday',
	'sunday',
];

// Midnight UTC of a Monday (2024-01-01): the reference week.
const REFERENCE_MONDAY_UTC = Date.UTC( 2024, 0, 1 );

/**
 * The UTC instant at which the station clock reads `day` `time`, in the
 * reference week, for `page.clock`.
 *
 * @param day  Station day.
 * @param time Station time, `HH:MM`.
 */
export function stationInstant( day: StationDay, time: string ): Date {
	const [ hours, minutes ] = time.split( ':' ).map( Number );
	const localMs =
		REFERENCE_MONDAY_UTC +
		DAYS.indexOf( day ) * 86_400_000 +
		( hours * 60 + minutes ) * 60_000;
	return new Date( localMs - STATION_OFFSET_HOURS * 3_600_000 );
}

/**
 * Shifts the clock of the page to `time` before its scripts run. Only `Date`
 * moves, by a fixed delta, and the timers stay real: `page.clock` also fakes
 * `performance`, which the Interactivity API reads to hydrate in WP 7.1.
 *
 * @param page Page.
 * @param time The time the page starts at.
 */
export async function shiftDate( page: Page, time: string ) {
	await page.addInitScript( ( target ) => {
		const RealDate = Date;
		const delta = target - RealDate.now();
		class ShiftedDate extends RealDate {
			constructor( ...args: ConstructorParameters< typeof Date > ) {
				super(
					...( ( args.length
						? args
						: [ RealDate.now() + delta ] ) as [ number ] )
				);
			}

			static now() {
				return RealDate.now() + delta;
			}
		}
		window.Date = ShiftedDate as DateConstructor;
	}, new Date( time ).getTime() );
}
