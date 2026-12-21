/**
 * External dependencies
 */
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Internal dependencies
 */
import {
	MARKER_STRINGS,
	adminData,
	mountStationScreen,
} from './support/mount-station-screen';

// Fixture: station 301 Test FM, with both SEO fields empty (ADR 0086).

const SEO_STRINGS = {
	...MARKER_STRINGS,
	seoCount: 'Character count: %d',
	seoCountOver:
		'Character count: %d. Longer text may be cut off in search results.',
	seoDefaultDescription: 'Listen to %s live',
};

/**
 * Mounts the screen with the SEO strings and the site name.
 *
 * @return {Promise<Object>} Mounted screen, with the two fields and counters.
 */
async function mount() {
	const screen = await mountStationScreen(
		adminData( {
			strings: SEO_STRINGS,
			seo: { siteName: 'Rock & Roll Radio' },
		} )
	);
	const byId = ( id ) => document.getElementById( id );
	return {
		...screen,
		title: byId( 'radplapag_station_seo_title' ),
		description: byId( 'radplapag_station_seo_description' ),
		titleCount: byId( 'radplapag_station_seo_title_count' ),
		descriptionCount: byId( 'radplapag_station_seo_description_count' ),
	};
}

/**
 * Types a value into a field, as the browser does: value, then `input`.
 *
 * @param {HTMLElement} field Input or textarea.
 * @param {string}      value Value.
 */
function type( field, value ) {
	field.value = value;
	field.dispatchEvent( new window.Event( 'input', { bubbles: true } ) );
}

/**
 * Adds the post title field of the edit screen (outside the meta boxes).
 *
 * @param {HTMLElement} form  Edit form.
 * @param {string}      value Title.
 * @return {HTMLInputElement} Title field.
 */
function addPostTitle( form, value ) {
	const title = document.createElement( 'input' );
	title.id = 'title';
	title.name = 'post_title';
	title.value = value;
	form.prepend( title );
	return title;
}

afterEach( () => {
	document.body.innerHTML = '';
	delete window.radplapagAdmin;
} );

describe( 'station SEO box', () => {
	it( 'fills both counters on load', async () => {
		const screen = await mount();

		expect( screen.titleCount.textContent ).toBe( 'Character count: 0' );
		expect( screen.descriptionCount.textContent ).toBe(
			'Character count: 0'
		);
		expect(
			screen.titleCount.classList.contains( 'radplapag-field-notice' )
		).toBe( false );
	} );

	it( 'updates the counter while typing', async () => {
		const screen = await mount();

		type( screen.title, 'Café 🎵' );

		expect( screen.titleCount.textContent ).toBe( 'Character count: 6' );
	} );

	it( 'adds the notice past the limit, in text and with the notice style, and takes it away', async () => {
		const screen = await mount();

		type( screen.description, 'x'.repeat( 156 ) );
		expect( screen.descriptionCount.textContent ).toBe(
			'Character count: 156. Longer text may be cut off in search results.'
		);
		expect(
			screen.descriptionCount.classList.contains(
				'radplapag-field-notice'
			)
		).toBe( true );

		type( screen.description, 'x'.repeat( 155 ) );
		expect( screen.descriptionCount.textContent ).toBe(
			'Character count: 155'
		);
		expect(
			screen.descriptionCount.classList.contains(
				'radplapag-field-notice'
			)
		).toBe( false );
	} );

	it( 'keeps the counter out of a live region', async () => {
		const screen = await mount();

		for ( const count of [ screen.titleCount, screen.descriptionCount ] ) {
			expect( count.hasAttribute( 'role' ) ).toBe( false );
			expect( count.hasAttribute( 'aria-live' ) ).toBe( false );
		}
	} );

	it( 'never blocks the save past the limit', async () => {
		const screen = await mount();

		type( screen.title, 'x'.repeat( 100 ) );
		type( screen.description, 'x'.repeat( 300 ) );

		expect( screen.submit().blocked ).toBe( false );
	} );

	it( 'remakes the placeholders when the station title changes', async () => {
		const screen = await mount();
		const title = addPostTitle( screen.form, 'Test FM' );

		type( title, 'Jazz FM' );
		expect( screen.title.placeholder ).toBe( 'Jazz FM' );
		expect( screen.description.placeholder ).toBe(
			'Listen to Jazz FM live'
		);

		type( title, '' );
		expect( screen.title.placeholder ).toBe( 'Rock & Roll Radio' );
		expect( screen.description.placeholder ).toBe(
			'Listen to Rock & Roll Radio live'
		);
	} );

	it( 'keeps the server placeholders until the title changes', async () => {
		const screen = await mount();

		expect( screen.title.placeholder ).toBe( 'Test FM' );
		expect( screen.description.placeholder ).toBe(
			'Listen to Test FM live'
		);
	} );

	it( 'works without the rules or the strings', async () => {
		const screen = await mountStationScreen( adminData( { strings: {} } ) );
		const title = addPostTitle( screen.form, 'Test FM' );

		type( document.getElementById( 'radplapag_station_seo_title' ), 'x' );
		type( title, '' );

		expect( screen.submit().blocked ).toBe( false );
	} );
} );
