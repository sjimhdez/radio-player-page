// @vitest-environment happy-dom
/**
 * External dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal dependencies
 */
import {
	backgroundOf,
	chipWarning,
	contrastRatio,
	parseColor,
} from '../../../blocks/now-playing/src/contrast.js';

// The colors the editor of the On Air block checks for contrast (ADR 0113): the
// background the canvas paints behind the card and the chip against it.
describe( 'now-playing contrast', () => {
	it.each( [
		[ '#f44336', [ 244, 67, 54, 1 ] ],
		[ '#0ef', [ 0, 238, 255, 1 ] ],
		[ '#12121280', [ 18, 18, 18, 128 / 255 ] ],
		[ 'rgb(18, 18, 18)', [ 18, 18, 18, 1 ] ],
		[ 'rgba(0, 0, 0, 0)', [ 0, 0, 0, 0 ] ],
		[ 'rgb(0 229 255 / 0.5)', [ 0, 229, 255, 0.5 ] ],
		[ 'transparent', [ 0, 0, 0, 0 ] ],
	] )( 'reads %s', ( value, expected ) => {
		expect( parseColor( value ) ).toEqual( expected );
	} );

	it.each( [ '', 'red', '#12', 'var(--x)' ] )(
		'gives null for %j',
		( value ) => {
			expect( parseColor( value ) ).toBeNull();
		}
	);

	it( 'measures the red chip on the default and the light backgrounds', () => {
		expect( contrastRatio( '#f44336', '#121212' ) ).toBeCloseTo( 5.09, 2 );
		expect( contrastRatio( '#ffffff', '#f44336' ) ).toBeCloseTo( 3.68, 2 );
		expect( contrastRatio( 'red', '#fff' ) ).toBeNull();
	} );

	it( 'takes the first painted background from the element up', () => {
		document.body.innerHTML =
			'<div style="background-color: rgb(240, 240, 240)"><div id="block" style="background-color: rgba(0, 0, 0, 0)"></div></div>';

		expect( backgroundOf( document.getElementById( 'block' ) ) ).toBe(
			'rgb(240, 240, 240)'
		);
	} );

	it( 'takes the background of the card itself', () => {
		document.body.innerHTML =
			'<div style="background-color: #fff"><div id="block" style="background-color: rgb(18, 18, 18)"></div></div>';

		expect( backgroundOf( document.getElementById( 'block' ) ) ).toBe(
			'rgb(18, 18, 18)'
		);
	} );

	it( 'falls back to white when nothing is painted', () => {
		document.body.innerHTML = '<div id="block"></div>';

		expect( backgroundOf( document.getElementById( 'block' ) ) ).toBe(
			'#ffffff'
		);
		expect( backgroundOf( null ) ).toBe( '#ffffff' );
	} );

	// Only a chosen color warns, as in schedule and programs-list: the default
	// red on the light background of the theme is AX7 (ADR 0114).
	it( 'does not warn without a chosen color', () => {
		expect( chipWarning( { chip: '', background: '#121212' } ) ).toBe(
			false
		);
		expect( chipWarning( { chip: '', background: '#ffffff' } ) ).toBe(
			false
		);
	} );

	it( 'warns about a chosen color below 4.5:1', () => {
		expect(
			chipWarning( { chip: '#ffcdd2', background: '#ffffff' } )
		).toBe( true );
		expect(
			chipWarning( { chip: '#b71c1c', background: '#ffffff' } )
		).toBe( false );
		expect(
			chipWarning( { chip: '#ffcdd2', background: '#121212' } )
		).toBe( false );
	} );
} );
