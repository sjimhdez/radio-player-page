// @vitest-environment happy-dom
/**
 * External dependencies
 */
import { describe, expect, it, vi } from 'vitest';

/**
 * Internal dependencies
 */
import {
	backgroundOf,
	chipWarning,
	contrastRatio,
	parseColor,
	resolveColor,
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

/**
 * A block in a fake canvas whose browser resolves any color to one value.
 *
 * @param {string}  computed What getComputedStyle() gives for the probe.
 * @param {boolean} valid    Whether the browser takes the value as a color.
 * @return {Object} The block, its probe and its document.
 */
function canvas( computed, valid = true ) {
	const probe = {
		style: {
			value: '',
			set color( value ) {
				this.value = valid ? value : '';
			},
			get color() {
				return this.value;
			},
		},
		remove: vi.fn(),
	};
	const document = {
		createElement: () => probe,
		body: { appendChild: vi.fn() },
		defaultView: { getComputedStyle: () => ( { color: computed } ) },
	};
	return { element: { ownerDocument: document }, probe, document };
}

// Colors of any format are resolved by the browser before they are measured, so
// the panel warns about them too; what it cannot give as rgb() does not warn
// (ADR 0119).
describe( 'resolveColor', () => {
	it.each( [
		[ '#ffff00bf', 'rgba(255, 255, 0, 0.75)' ],
		[ 'rgb(255 255 0)', 'rgb(255, 255, 0)' ],
		[ 'hsl(60 100% 50%)', 'rgb(255, 255, 0)' ],
		[ 'yellow', 'rgb(255, 255, 0)' ],
	] )( 'resolves %s to a color that warns on white', ( value, computed ) => {
		const { element, probe, document } = canvas( computed );

		const chip = resolveColor( value, element );

		expect( chip ).toBe( computed );
		expect( chipWarning( { chip, background: '#ffffff' } ) ).toBe( true );
		expect( document.body.appendChild ).toHaveBeenCalledWith( probe );
		expect( probe.remove ).toHaveBeenCalled();
	} );

	it( 'gives null for what the browser does not give as rgb()', () => {
		const { element } = canvas( 'oklch(0.9 0.1 100)' );

		expect( resolveColor( 'oklch(90% 0.1 100)', element ) ).toBeNull();
	} );

	it( 'gives null for a value the browser does not take', () => {
		const { element, document } = canvas( 'rgb(0, 0, 0)', false );

		expect( resolveColor( 'reddish', element ) ).toBeNull();
		expect( document.body.appendChild ).not.toHaveBeenCalled();
	} );

	it( 'gives null without the canvas and an empty string without a color', () => {
		expect( resolveColor( '#ffff00', null ) ).toBeNull();
		expect( resolveColor( '', canvas( 'rgb(0, 0, 0)' ).element ) ).toBe(
			''
		);
	} );
} );
