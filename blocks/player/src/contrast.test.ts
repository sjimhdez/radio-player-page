// The colors the editor checks for contrast (ADR 0113): the background behind the
// card as the canvas paints it, the accent of the preview, and the warnings of the
// Play button (WCAG 1.4.11, 3:1).
import { describe, expect, it } from 'vitest';

import {
	accentOf,
	backgroundOf,
	buttonWarning,
	chipWarning,
	contrastRatio,
	parseColor,
} from './contrast';

describe( 'parseColor', () => {
	it.each( [
		[ '#f44336', [ 244, 67, 54, 1 ] ],
		[ '#F44336', [ 244, 67, 54, 1 ] ],
		[ '#0ef', [ 0, 238, 255, 1 ] ],
		[ '#12121280', [ 18, 18, 18, 128 / 255 ] ],
		[ 'rgb(18, 18, 18)', [ 18, 18, 18, 1 ] ],
		[ 'rgba(0, 0, 0, 0)', [ 0, 0, 0, 0 ] ],
		[ 'rgb(0 229 255 / 0.5)', [ 0, 229, 255, 0.5 ] ],
		[ ' rgb(240, 240, 240) ', [ 240, 240, 240, 1 ] ],
		[ 'transparent', [ 0, 0, 0, 0 ] ],
	] )( 'reads %s', ( value, expected ) => {
		expect( parseColor( value ) ).toEqual( expected );
	} );

	it.each( [ '', 'red', '#12', 'var(--x)', 'linear-gradient(red, blue)' ] )(
		'gives null for %j',
		( value ) => {
			expect( parseColor( value ) ).toBeNull();
		}
	);
} );

describe( 'contrastRatio', () => {
	it( 'measures the red chip on the default and the light backgrounds', () => {
		expect( contrastRatio( '#f44336', '#121212' ) ).toBeCloseTo( 5.09, 2 );
		expect( contrastRatio( '#f44336', '#ffffff' ) ).toBeCloseTo( 3.68, 2 );
		expect( contrastRatio( '#ffffff', '#f44336' ) ).toBeCloseTo( 3.68, 2 );
	} );

	it( 'reads computed colors', () => {
		expect( contrastRatio( 'rgb(0, 0, 0)', 'rgb(255, 255, 255)' ) ).toBe(
			21
		);
	} );

	it( 'gives null when a color is not readable', () => {
		expect( contrastRatio( 'red', '#fff' ) ).toBeNull();
	} );
} );

describe( 'backgroundOf', () => {
	it( 'takes the first painted background from the element up', () => {
		document.body.innerHTML =
			'<div id="page" style="background-color: rgb(240, 240, 240)"><div id="group"><div id="block"></div></div></div>';
		const block = document.getElementById( 'block' )!;

		expect( backgroundOf( block ) ).toBe( 'rgb(240, 240, 240)' );
	} );

	it( 'takes the background of the element itself', () => {
		document.body.innerHTML =
			'<div style="background-color: #fff"><div id="block" style="background-color: rgb(18, 18, 18)"></div></div>';

		expect( backgroundOf( document.getElementById( 'block' )! ) ).toBe(
			'rgb(18, 18, 18)'
		);
	} );

	it( 'skips transparent backgrounds', () => {
		document.body.innerHTML =
			'<div style="background-color: rgb(0, 51, 68)"><div id="block" style="background-color: rgba(0, 0, 0, 0)"></div></div>';

		expect( backgroundOf( document.getElementById( 'block' )! ) ).toBe(
			'rgb(0, 51, 68)'
		);
	} );

	it( 'falls back to white when nothing is painted', () => {
		document.body.innerHTML = '<div id="block"></div>';

		expect( backgroundOf( document.getElementById( 'block' )! ) ).toBe(
			'#ffffff'
		);
	} );

	it( 'falls back to white without an element', () => {
		expect( backgroundOf( null ) ).toBe( '#ffffff' );
	} );
} );

describe( 'accentOf', () => {
	it( 'reads the accent of the card in the preview', () => {
		document.body.innerHTML =
			'<div id="block" class="wp-block-radplapag-player"><div class="wp-block-radplapag-player__preview"><div class="wp-block-radplapag-player" style="--radplapag-player-accent:#90CAF9;--radplapag-player-on-air:#00e5ff"></div></div></div>';

		expect( accentOf( document.getElementById( 'block' )! ) ).toBe(
			'#90CAF9'
		);
	} );

	it( 'gives null before the preview arrives', () => {
		document.body.innerHTML =
			'<div id="block" class="wp-block-radplapag-player"></div>';

		expect( accentOf( document.getElementById( 'block' )! ) ).toBeNull();
		expect( accentOf( null ) ).toBeNull();
	} );
} );

describe( 'buttonWarning', () => {
	it( 'passes an accent that stands out from the background', () => {
		expect(
			buttonWarning( { accent: '#009ace', background: '#ffffff' } )
		).toBe( false );
	} );

	it( 'warns about an accent close to the background', () => {
		expect(
			buttonWarning( { accent: '#ffffff', background: '#ffffff' } )
		).toBe( true );
		expect(
			buttonWarning( { accent: '#90caf9', background: '#ffffff' } )
		).toBe( true );
	} );

	it( 'passes a dark accent on white: the icon turns white (ADR 0114)', () => {
		expect(
			buttonWarning( { accent: '#1a237e', background: '#ffffff' } )
		).toBe( false );
	} );

	it( 'says nothing while a color is unknown', () => {
		expect( buttonWarning( { accent: null, background: '#fff' } ) ).toBe(
			false
		);
	} );
} );

describe( 'chipWarning', () => {
	it( 'says nothing without a chosen color, also on white (ADR 0114)', () => {
		expect( chipWarning( { chip: '', background: '#121212' } ) ).toBe(
			false
		);
		expect(
			chipWarning( { chip: '', background: 'rgb(255, 255, 255)' } )
		).toBe( false );
	} );

	it( 'checks the chosen color instead of the red', () => {
		expect(
			chipWarning( { chip: '#b71c1c', background: '#ffffff' } )
		).toBe( false );
		expect(
			chipWarning( { chip: '#90caf9', background: '#ffffff' } )
		).toBe( true );
	} );
} );
