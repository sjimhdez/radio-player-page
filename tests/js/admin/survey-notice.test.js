/**
 * External dependencies
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The notice as Survey_Notice::notice() prints it, with the X that core's
// common.js adds to every .is-dismissible notice, and another plugin's notice.
// The link has a local href and no target, so happy-dom never leaves the page.
const NOTICES_HTML = `
	<div class="notice notice-info is-dismissible radplapag-survey-notice" data-nonce="abc123">
		<p>Radio Player Page: Help set the priorities for 2027. The survey is anonymous.
		<a href="#survey" rel="noopener noreferrer">Take the Radio Player Page community survey</a></p>
		<button type="button" class="notice-dismiss"><span class="screen-reader-text">Dismiss this notice.</span></button>
	</div>
	<div class="notice notice-success is-dismissible other-notice">
		<p>Another plugin.</p>
		<button type="button" class="notice-dismiss"></button>
	</div>
`;

/**
 * Mounts the notices and runs `admin/js/survey-notice.js` with a fake `fetch`.
 *
 * @return {Promise<import('vitest').Mock>} The fake `fetch`.
 */
async function mountNotice() {
	document.body.innerHTML = NOTICES_HTML;
	globalThis.ajaxurl = '/wp-admin/admin-ajax.php';
	const fetch = vi.fn( () => Promise.resolve( { ok: true } ) );
	globalThis.fetch = fetch;
	vi.resetModules();
	await import( '../../../admin/js/survey-notice.js' );
	return fetch;
}

/**
 * Clicks an element, as the user does.
 *
 * @param {string} selector Selector of the element.
 */
function click( selector ) {
	document.querySelector( selector ).click();
}

describe( 'survey-notice.js', () => {
	let listeners;

	beforeEach( () => {
		// Each import adds a listener to document; remove them after the test.
		listeners = [];
		const add = document.addEventListener.bind( document );
		vi.spyOn( document, 'addEventListener' ).mockImplementation(
			( type, listener, options ) => {
				listeners.push( [ type, listener, options ] );
				add( type, listener, options );
			}
		);
	} );

	const realFetch = globalThis.fetch;

	afterEach( () => {
		vi.restoreAllMocks();
		globalThis.fetch = realFetch;
		for ( const [ type, listener, options ] of listeners ) {
			document.removeEventListener( type, listener, options );
		}
		document.body.innerHTML = '';
		delete globalThis.ajaxurl;
	} );

	it( 'posts the dismissal with the nonce when the X is clicked', async () => {
		const fetch = await mountNotice();

		click( '.radplapag-survey-notice .notice-dismiss' );

		expect( fetch ).toHaveBeenCalledTimes( 1 );
		const [ url, options ] = fetch.mock.calls[ 0 ];
		expect( url ).toBe( '/wp-admin/admin-ajax.php' );
		expect( options.method ).toBe( 'POST' );
		expect( options.credentials ).toBe( 'same-origin' );
		expect(
			Object.fromEntries( new URLSearchParams( options.body ) )
		).toEqual( {
			action: 'radplapag_dismiss_survey',
			_ajax_nonce: 'abc123',
		} );
	} );

	it( 'posts the dismissal when the X inside it is the target', async () => {
		const fetch = await mountNotice();

		click( '.radplapag-survey-notice .notice-dismiss .screen-reader-text' );

		expect( fetch ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not dismiss when the survey link is clicked', async () => {
		const fetch = await mountNotice();

		click( '.radplapag-survey-notice a' );

		expect( fetch ).not.toHaveBeenCalled();
	} );

	it( 'ignores the X of other notices', async () => {
		const fetch = await mountNotice();

		click( '.other-notice .notice-dismiss' );

		expect( fetch ).not.toHaveBeenCalled();
	} );

	it( 'does not throw when the request fails', async () => {
		const fetch = await mountNotice();
		fetch.mockImplementation( () =>
			Promise.reject( new Error( 'offline' ) )
		);

		expect( () =>
			click( '.radplapag-survey-notice .notice-dismiss' )
		).not.toThrow();
		await Promise.resolve();
		expect( fetch ).toHaveBeenCalledTimes( 1 );
	} );
} );
