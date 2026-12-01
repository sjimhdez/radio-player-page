import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { readSeed } from './seed';
import { stationInstant, type StationDay } from './support/clock';

/**
 * Scenario 6 (spec 0002 §4.4): the schedule and all-programs modals, with the
 * grid of docs/known-issues.md seeded in `E2E MP3`.
 */

/**
 * Opens the MP3 station with the browser clock at the station's `day` `time`.
 *
 * @param page Player page.
 * @param day  Station day.
 * @param time Station time, `HH:MM`.
 */
async function openAt( page: Page, day: StationDay, time: string ) {
	await page.clock.install( { time: stationInstant( day, time ) } );
	await page.goto( readSeed().urls.mp3 );
	await expect( page.getByRole( 'button', { name: 'Play' } ) ).toBeVisible();
}

/**
 * Opens the schedule modal and returns it.
 *
 * @param page Player page.
 */
async function openSchedule( page: Page ) {
	await page.getByRole( 'button', { name: 'Weekly Schedule' } ).click();
	const dialog = page.getByRole( 'dialog' );
	await expect( dialog ).toBeVisible();
	return dialog;
}

/**
 * Opens the all-programs modal and returns it.
 *
 * @param page Player page.
 */
async function openAllPrograms( page: Page ) {
	await page.getByRole( 'button', { name: 'Radio Shows' } ).click();
	const dialog = page.getByRole( 'dialog' );
	await expect( dialog ).toBeVisible();
	return dialog;
}

/**
 * The card of a program inside a modal.
 *
 * @param dialog  Open modal.
 * @param program Program name.
 */
function card( dialog: ReturnType< Page[ 'getByRole' ] >, program: string ) {
	return dialog
		.locator( '.MuiCard-root' )
		.filter( { has: dialog.page().getByText( program, { exact: true } ) } );
}

test( 'closes the schedule modal with Escape', async ( { page } ) => {
	await openAt( page, 'monday', '06:00' );
	const dialog = await openSchedule( page );

	await page.keyboard.press( 'Escape' );

	await expect( dialog ).toBeHidden();
} );

test( 'closes the schedule modal with its button', async ( { page } ) => {
	await openAt( page, 'monday', '06:00' );
	const dialog = await openSchedule( page );

	await dialog.getByRole( 'button', { name: 'Close' } ).click();

	await expect( dialog ).toBeHidden();
} );

test( 'lists the days from today, skipping empty ones, with the rerun marked', async ( {
	page,
} ) => {
	await openAt( page, 'tuesday', '01:00' );
	const dialog = await openSchedule( page );

	await expect( dialog.getByRole( 'heading', { level: 3 } ) ).toHaveText( [
		'Tuesday',
		'Wednesday',
		'Saturday',
		'Sunday',
		'Monday',
	] );
	await expect( card( dialog, 'E2E Program B' ) ).toContainText(
		'10:00-14:00(Rerun)'
	);
	await expect( card( dialog, 'E2E Program A' ) ).not.toContainText(
		'(Rerun)'
	);
} );

test( 'marks the previous day slot crossing midnight as on air in the schedule modal (C4)', async ( {
	page,
} ) => {
	await openAt( page, 'tuesday', '01:00' );
	const dialog = await openSchedule( page );

	// C (Monday 22:00–02:00) is still on air on Tuesday at 01:00.
	await expect( dialog.getByText( 'On Air', { exact: true } ) ).toHaveCount(
		1
	);
	await expect( card( dialog, 'E2E Program C' ) ).toContainText( 'On Air' );
} );

test( 'marks the previous day slot crossing midnight as on air in the all-programs modal (C4)', async ( {
	page,
} ) => {
	await openAt( page, 'tuesday', '01:00' );
	const dialog = await openAllPrograms( page );

	await expect( dialog.getByText( 'On Air', { exact: true } ) ).toHaveCount(
		1
	);
	await expect( card( dialog, 'E2E Program C' ) ).toContainText( 'On Air' );
} );

test( 'shows the times without "Show more" when there is no extended description (C6)', async ( {
	page,
} ) => {
	await openAt( page, 'tuesday', '01:00' );
	const dialog = await openAllPrograms( page );
	const programH = card( dialog, 'E2E Program H' );

	await expect( programH ).toContainText( 'Program H description.' );
	// The times are collapsed off air (ADR 0079).
	await programH.getByRole( 'button', { name: 'Broadcast Times' } ).click();
	await expect(
		programH.getByText( 'Wednesday, 00:05 to 01:00', { exact: true } )
	).toBeVisible();
	await expect(
		programH.getByRole( 'button', { name: 'Show more' } )
	).toHaveCount( 0 );
} );

test( 'hides only the extended description until "Show more" (C6)', async ( {
	page,
} ) => {
	await openAt( page, 'tuesday', '01:00' );
	const dialog = await openAllPrograms( page );
	const programA = card( dialog, 'E2E Program A' );
	const extended = programA.getByText( 'Program A extended description.', {
		exact: true,
	} );

	// The times are collapsed off air (ADR 0079).
	await programA.getByRole( 'button', { name: 'Broadcast Times' } ).click();
	await expect(
		programA.getByText( 'Monday, 06:00 to 10:00', { exact: true } )
	).toBeVisible();
	await expect( extended ).toBeHidden();

	await programA.getByRole( 'button', { name: 'Show more' } ).click();

	await expect( extended ).toBeVisible();
	await expect(
		programA.getByRole( 'button', { name: 'Show less' } )
	).toBeVisible();
} );

test( 'collapses the broadcast times off air and says when the radio show next airs', async ( {
	page,
} ) => {
	await openAt( page, 'tuesday', '01:00' );
	const dialog = await openAllPrograms( page );
	const programA = card( dialog, 'E2E Program A' );
	const timesA = programA.getByRole( 'button', { name: 'Broadcast Times' } );

	await expect( timesA ).toHaveAttribute( 'aria-expanded', 'false' );
	// The hidden comma is out of the flow, so engines may add spaces around it.
	await expect( timesA ).toHaveAccessibleName(
		/^Broadcast Times\s*,\s*Next airs Monday at 06:00$/
	);
	await expect( timesA ).toHaveAccessibleDescription( 'E2E Program A' );
	await expect(
		programA.getByText( 'Monday, 06:00 to 10:00', { exact: true } )
	).toBeHidden();
} );

test( 'opens the broadcast times of the radio show on air from yesterday, without a summary (C4)', async ( {
	page,
} ) => {
	await openAt( page, 'tuesday', '01:00' );
	const dialog = await openAllPrograms( page );
	const programC = card( dialog, 'E2E Program C' );

	await expect(
		programC.getByRole( 'button', { name: 'Broadcast Times' } )
	).toHaveAttribute( 'aria-expanded', 'true' );
	await expect(
		programC.getByText( 'Monday, 22:00 to 02:00', { exact: true } )
	).toBeVisible();
	await expect( programC ).not.toContainText( 'Next airs' );
} );

test( 'groups the days that share a start and an end', async ( { page } ) => {
	await page.goto( readSeed().urls.always );
	const dialog = await openAllPrograms( page );
	const programA = card( dialog, 'E2E Program A' );

	await expect(
		programA.getByRole( 'button', { name: 'Broadcast Times' } )
	).toHaveAttribute( 'aria-expanded', 'true' );
	await expect(
		programA.getByText( 'Monday to Sunday, 00:00 to 00:00', {
			exact: true,
		} )
	).toBeVisible();
} );

test( 'opens and closes the broadcast times with Enter and Space, keeping the focus', async ( {
	page,
} ) => {
	await openAt( page, 'tuesday', '01:00' );
	const dialog = await openAllPrograms( page );
	const timesA = card( dialog, 'E2E Program A' ).getByRole( 'button', {
		name: 'Broadcast Times',
	} );

	await timesA.focus();
	await page.keyboard.press( 'Enter' );
	await expect( timesA ).toHaveAttribute( 'aria-expanded', 'true' );
	await expect( timesA ).toBeFocused();

	await page.keyboard.press( 'Space' );
	await expect( timesA ).toHaveAttribute( 'aria-expanded', 'false' );
	await expect( timesA ).toBeFocused();
} );
