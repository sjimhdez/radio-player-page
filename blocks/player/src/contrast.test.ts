// The colors the editor checks for contrast (ADR 0113): the background behind the
// card as the canvas paints it, the accent of the preview, and the warnings of the
// Play button (WCAG 1.4.11, 3:1).
import { describe, expect, it, vi } from 'vitest';

import {
	accentOf,
	backgroundOf,
	buttonWarning,
	chipWarning,
	contrastRatio,
	parseColor,
	resolveColor,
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

/**
 * A block in a fake canvas whose browser resolves any color to one value.
 *
 * @param computed What getComputedStyle() gives for the probe.
 * @param valid    Whether the browser takes the value as a color.
 * @return The block, its probe and its document.
 */
function canvas( computed: string, valid = true ) {
	const probe = {
		style: {
			value: '',
			set color( value: string ) {
				this.value = valid ? value : '';
			},
			get color(): string {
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
	const element = { ownerDocument: document } as unknown as Element;
	return { element, probe, document };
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

		const color = resolveColor( value, element );

		expect( color ).toBe( computed );
		expect(
			chipWarning( { chip: color ?? '', background: '#ffffff' } )
		).toBe( true );
		expect(
			buttonWarning( { accent: color, background: '#ffffff' } )
		).toBe( true );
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
