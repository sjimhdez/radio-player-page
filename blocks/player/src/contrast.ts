// The colors the editor checks for contrast in the color panel (ADR 0113 and
// 0114). The background is the one the canvas paints behind the card, as core
// reads it for its own blocks, so a chosen color and the theme both count.

/** A color as red, green and blue from 0 to 255, and alpha from 0 to 1. */
export type Rgba = [ number, number, number, number ];

/** What the canvas shows when no element paints a background. */
const CANVAS_BACKGROUND = '#ffffff';

/** Minimum contrast of the chip, small bold text (WCAG 1.4.3). */
const TEXT_CONTRAST = 4.5;

/** Minimum contrast of the button against the card (WCAG 1.4.11). */
const NON_TEXT_CONTRAST = 3;

/**
 * Reads a hex color or a computed rgb()/rgba() one.
 *
 * @param value Color such as '#f44336', '#0ef' or 'rgb(18, 18, 18)'.
 * @return The color, or null when it is not one of those forms.
 */
export function parseColor( value: string ): Rgba | null {
	const color = value.trim().toLowerCase();
	if ( color === 'transparent' ) {
		return [ 0, 0, 0, 0 ];
	}
	const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec( color );
	if ( hex ) {
		const digits =
			hex[ 1 ].length === 3
				? hex[ 1 ].replace( /./g, ( digit ) => digit + digit )
				: hex[ 1 ];
		const [ r, g, b, a = 255 ] = ( digits.match( /../g ) ?? [] ).map(
			( pair ) => parseInt( pair, 16 )
		);
		return [ r, g, b, a / 255 ];
	}
	const rgb =
		/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/.exec(
			color
		);
	if ( rgb ) {
		return [
			Number( rgb[ 1 ] ),
			Number( rgb[ 2 ] ),
			Number( rgb[ 3 ] ),
			rgb[ 4 ] === undefined ? 1 : Number( rgb[ 4 ] ),
		];
	}
	return null;
}

/**
 * The color the browser paints for a chosen one, read from a probe in the canvas,
 * so names, hsl() and the palette variables are measured too (ADR 0119). The
 * probe goes in the body, out of the block the panel watches.
 *
 * @param value   Color as the attribute or the preview holds it.
 * @param element The block in the canvas.
 * @return The computed color, '' without a value, or null when the browser does not give it as rgb().
 */
export function resolveColor(
	value: string,
	element: Element | null
): string | null {
	if ( ! value ) {
		return '';
	}
	const document = element?.ownerDocument;
	const view = document?.defaultView;
	if ( ! document || ! view ) {
		return null;
	}
	const probe = document.createElement( 'span' );
	probe.style.color = value;
	if ( ! probe.style.color ) {
		return null;
	}
	document.body.appendChild( probe );
	const color = view.getComputedStyle( probe ).color;
	probe.remove();
	return parseColor( color ) ? color : null;
}

/**
 * Relative luminance of a color (WCAG 2.2).
 *
 * @param color The color.
 * @return Luminance from 0 to 1.
 */
function luminance( color: Rgba ): number {
	const [ lr, lg, lb ] = color.slice( 0, 3 ).map( ( channel ) => {
		const c = channel / 255;
		return c <= 0.04045 ? c / 12.92 : ( ( c + 0.055 ) / 1.055 ) ** 2.4;
	} );
	return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

/**
 * Contrast ratio of two colors, as WCAG 2.2 defines it.
 *
 * @param a First color.
 * @param b Second color.
 * @return Ratio from 1 to 21, or null when a color is not readable.
 */
export function contrastRatio( a: string, b: string ): number | null {
	const first = parseColor( a );
	const second = parseColor( b );
	if ( ! first || ! second ) {
		return null;
	}
	const [ hi, lo ] = [ luminance( first ), luminance( second ) ].sort(
		( x, y ) => y - x
	);
	return ( hi + 0.05 ) / ( lo + 0.05 );
}

/**
 * The background the canvas paints behind an element: its own or that of the
 * first ancestor with one that is not transparent.
 *
 * @param element The block in the canvas.
 * @return The computed color, or white when nothing paints one.
 */
export function backgroundOf( element: Element | null ): string {
	const view = element?.ownerDocument.defaultView;
	for (
		let current = element;
		current && view;
		current = current.parentElement
	) {
		const color = view.getComputedStyle( current ).backgroundColor;
		const parsed = parseColor( color );
		if ( parsed && parsed[ 3 ] > 0 ) {
			return color;
		}
	}
	return CANVAS_BACKGROUND;
}

/**
 * The accent of the card in the preview: the chosen one or that of the color
 * scheme of the station, which only the server render knows.
 *
 * @param element The block in the canvas.
 * @return The accent, or null before the preview arrives.
 */
export function accentOf( element: Element | null ): string | null {
	const card = element?.querySelector< HTMLElement >(
		'[style*="--radplapag-player-accent"]'
	);
	const accent = card?.style
		.getPropertyValue( '--radplapag-player-accent' )
		.trim();
	return accent || null;
}

/**
 * Whether the accent circle of the Play button is hard to see on the background
 * behind the card. Its icon is black or white, whichever contrasts more with the
 * accent (ADR 0114), so it is not checked.
 *
 * @param colors            The colors of the card.
 * @param colors.accent     The accent, or null while unknown.
 * @param colors.background The background behind the card.
 * @return True below 3:1.
 */
export function buttonWarning( {
	accent,
	background,
}: {
	accent: string | null;
	background: string;
} ): boolean {
	if ( ! accent ) {
		return false;
	}
	const ratio = contrastRatio( accent, background );
	return ratio !== null && ratio < NON_TEXT_CONTRAST;
}

/**
 * Whether a chosen «On Air» chip color is hard to read on the background behind
 * the card. Without one, the red is not checked: on a light theme it is AX7, the
 * same on every site (ADR 0114).
 *
 * @param colors            The colors of the card.
 * @param colors.chip       The chosen chip color, or empty for the red.
 * @param colors.background The background behind the card.
 * @return True below 4.5:1.
 */
export function chipWarning( {
	chip,
	background,
}: {
	chip: string;
	background: string;
} ): boolean {
	if ( ! chip ) {
		return false;
	}
	const ratio = contrastRatio( chip, background );
	return ratio !== null && ratio < TEXT_CONTRAST;
}
