/**
 * The colors the editor checks for contrast in the color panel (ADR 0113). The
 * background is the one the canvas paints behind the card, as core reads it for
 * its own blocks, so a chosen color and the theme both count.
 * Each block keeps its own copy (ADR 0020).
 */

/** What the canvas shows when no element paints a background. */
const CANVAS_BACKGROUND = '#ffffff';

/** Minimum contrast of the chip, small bold text (WCAG 1.4.3). */
const TEXT_CONTRAST = 4.5;

/**
 * Reads a hex color or a computed rgb()/rgba() one.
 *
 * @param {string} value Color such as '#f44336', '#0ef' or 'rgb(18, 18, 18)'.
 * @return {number[]|null} Red, green and blue from 0 to 255 and alpha from 0 to 1, or null when it is not one of those forms.
 */
export function parseColor( value ) {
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
		const [ r, g, b, a = 255 ] = digits
			.match( /../g )
			.map( ( pair ) => parseInt( pair, 16 ) );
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
 * @param {string}       value   Color as the attribute holds it.
 * @param {Element|null} element The block in the canvas.
 * @return {string|null} The computed color, '' without a value, or null when the browser does not give it as rgb().
 */
export function resolveColor( value, element ) {
	if ( ! value ) {
		return '';
	}
	const document = element?.ownerDocument;
	const view = document?.defaultView;
	if ( ! view ) {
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
 * @param {number[]} color The color, as parseColor() gives it.
 * @return {number} Luminance from 0 to 1.
 */
function luminance( color ) {
	const [ lr, lg, lb ] = color.slice( 0, 3 ).map( ( channel ) => {
		const c = channel / 255;
		return c <= 0.04045 ? c / 12.92 : ( ( c + 0.055 ) / 1.055 ) ** 2.4;
	} );
	return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

/**
 * Contrast ratio of two colors, as WCAG 2.2 defines it.
 *
 * @param {string} a First color.
 * @param {string} b Second color.
 * @return {number|null} Ratio from 1 to 21, or null when a color is not readable.
 */
export function contrastRatio( a, b ) {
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
 * @param {Element|null} element The block in the canvas.
 * @return {string} The computed color, or white when nothing paints one.
 */
export function backgroundOf( element ) {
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
 * Whether a chosen «On Air» chip color is hard to read on the background behind
 * the card. The default red does not warn, as in schedule and programs-list
 * (ADR 0114).
 *
 * @param {Object} colors            The colors of the card.
 * @param {string} colors.chip       The chosen chip color, or empty for the red.
 * @param {string} colors.background The background behind the card.
 * @return {boolean} True with a chosen color below 4.5:1.
 */
export function chipWarning( { chip, background } ) {
	if ( ! chip ) {
		return false;
	}
	const ratio = contrastRatio( chip, background );
	return ratio !== null && ratio < TEXT_CONTRAST;
}
