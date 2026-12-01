import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { ADMIN_STATE } from './seed';
import { wpCli } from './support/wp-cli';

/**
 * The new year survey (spec 0030 A12, ADR 0080): the X dismisses the notice for
 * good and the survey link does not. The seed puts the start mark at seeding time, so these
 * tests move it 49 hours back and put it back when they finish.
 *
 * The window ends on January 31, 2027 at 00:00 in the site's time zone
 * (Asia/Kolkata in e2e), with the server's real date, so the tests skip
 * themselves from then on: the release after 3.7.0 removes the survey.
 */

const SURVEY_URL = 'https://forms.gle/5qgyR9FZkwvSpqAv9';
const WINDOW_END = new Date( '2027-01-31T00:00:00+05:30' );

test.skip( new Date() >= WINDOW_END, 'The survey window is over.' );
test.use( { storageState: ADMIN_STATE } );
test.describe.configure( { mode: 'serial' } );

/**
 * Sets the start mark, in Unix seconds.
 *
 * @param since Start mark.
 */
function setSince( since: number ) {
	wpCli( 'option', 'update', 'radplapag_survey_since', String( since ) );
}

/**
 * Removes the admin's dismissal, if any.
 */
function undismiss() {
	try {
		wpCli(
			'user',
			'meta',
			'delete',
			'admin',
			'radplapag_survey_dismissed'
		);
	} catch {
		// Nothing to delete.
	}
}

/**
 * Answers the survey form with a local page, so the new tab never reaches the
 * internet (the fixture only routes the test's own page).
 *
 * @param context Browser context.
 */
async function stubSurveyForm( context: BrowserContext ) {
	await context.route( `${ SURVEY_URL }**`, ( route ) =>
		route.fulfill( {
			contentType: 'text/html',
			body: '<!doctype html><title>Survey</title>',
		} )
	);
}

/**
 * The survey notice on the Dashboard.
 *
 * @param page Admin page.
 */
async function openDashboard( page: Page ) {
	await page.goto( '/wp-admin/' );
	return page.locator( '.radplapag-survey-notice' );
}

test.beforeEach( () => {
	setSince( Math.floor( Date.now() / 1000 ) - 49 * 3600 );
	undismiss();
} );

test.afterAll( () => {
	setSince( Math.floor( Date.now() / 1000 ) );
	undismiss();
} );

test( 'the X dismisses the notice and it does not come back', async ( {
	page,
} ) => {
	const notice = await openDashboard( page );
	await expect( notice ).toBeVisible();

	const dismissed = page.waitForResponse(
		( response ) =>
			response.url().includes( '/wp-admin/admin-ajax.php' ) &&
			response.request().method() === 'POST'
	);
	await notice.locator( '.notice-dismiss' ).click();
	expect( ( await dismissed ).status() ).toBe( 200 );
	await expect( notice ).toBeHidden();

	await page.reload();
	await expect( page.locator( '.radplapag-survey-notice' ) ).toHaveCount( 0 );
	expect(
		wpCli( 'user', 'meta', 'get', 'admin', 'radplapag_survey_dismissed' )
	).toBe( '1' );
} );

test( 'the survey link opens the form in a new tab and does not dismiss the notice', async ( {
	page,
	context,
} ) => {
	await stubSurveyForm( context );
	const notice = await openDashboard( page );
	const link = notice.getByRole( 'link', {
		name: 'Take the Radio Player Page community survey (opens in a new tab)',
	} );

	const popup = context.waitForEvent( 'page' );
	await link.click();
	const form = await popup;
	await form.waitForLoadState();
	expect( form.url() ).toBe( SURVEY_URL );
	await form.close();

	await page.reload();
	await expect( page.locator( '.radplapag-survey-notice' ) ).toBeVisible();
} );

test( 'does not show before 48 hours', async ( { page } ) => {
	setSince( Math.floor( Date.now() / 1000 ) - 47 * 3600 );

	await openDashboard( page );
	await expect( page.locator( '.radplapag-survey-notice' ) ).toHaveCount( 0 );
} );
