/**
 * External dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal dependencies
 */
import rules from '../../../admin/js/seo-rules.js';

/** Strings as radplapagAdmin.strings gives them. */
const STRINGS = {
	seoCount: 'Character count: %d',
	seoCountOver:
		'Character count: %d. Longer text may be cut off in search results.',
};

describe( 'seo rules: count', () => {
	it( 'counts code points, not UTF-16 units', () => {
		expect( rules.count( '' ) ).toBe( 0 );
		expect( rules.count( 'Radio' ) ).toBe( 5 );
		expect( rules.count( 'Café 🎵' ) ).toBe( 6 );
	} );

	it( 'counts the spaces at the ends, untrimmed', () => {
		expect( rules.count( '  a  ' ) ).toBe( 5 );
	} );
} );

describe( 'seo rules: counter', () => {
	it( 'says the count, without the notice up to the limit', () => {
		expect(
			rules.counter( 'seo_title', 'x'.repeat( 60 ), STRINGS )
		).toEqual( { text: 'Character count: 60', over: false } );
		expect(
			rules.counter( 'seo_description', 'x'.repeat( 155 ), STRINGS )
		).toEqual( { text: 'Character count: 155', over: false } );
	} );

	it( 'adds the notice past the limit of each field', () => {
		expect(
			rules.counter( 'seo_title', 'x'.repeat( 61 ), STRINGS )
		).toEqual( {
			text: 'Character count: 61. Longer text may be cut off in search results.',
			over: true,
		} );
		expect(
			rules.counter( 'seo_description', 'x'.repeat( 156 ), STRINGS )
		).toEqual( {
			text: 'Character count: 156. Longer text may be cut off in search results.',
			over: true,
		} );
	} );

	it( 'counts an emoji as one character against the limit', () => {
		expect(
			rules.counter( 'seo_title', '🎵'.repeat( 60 ), STRINGS ).over
		).toBe( false );
	} );

	it( 'gives the limits of the two fields', () => {
		expect( rules.LIMITS ).toEqual( {
			seo_title: 60,
			seo_description: 155,
		} );
	} );
} );

describe( 'seo rules: placeholders', () => {
	it( 'uses the station title', () => {
		expect(
			rules.placeholders( 'Test FM', 'My Site', 'Listen to %s live' )
		).toEqual( {
			title: 'Test FM',
			description: 'Listen to Test FM live',
		} );
	} );

	it( "falls back to the site name without a title, or with '0', as PHP's empty()", () => {
		for ( const title of [ '', '0' ] ) {
			expect(
				rules.placeholders( title, 'My Site', 'Listen to %s live' )
			).toEqual( {
				title: 'My Site',
				description: 'Listen to My Site live',
			} );
		}
	} );

	it( 'keeps a $ pattern of the title as typed', () => {
		expect(
			rules.placeholders( "Rock $& Roll $'", 'S', 'Listen to %s live' )
				.description
		).toBe( "Listen to Rock $& Roll $' live" );
	} );
} );
