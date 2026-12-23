import {
	InspectorControls,
	// The control core uses for its own block colors; no stable API puts an item in the color panel (ADR 0096).
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalColorGradientSettingsDropdown as ColorGradientSettingsDropdown,
	// The palettes of the theme, the default and the user, as core's color panel shows them (ADR 0096).
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalUseMultipleOriginColorsAndGradients as useMultipleOriginColorsAndGradients,
} from '@wordpress/block-editor';
import { Notice } from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import { __, _x } from '@wordpress/i18n';

import { backgroundOf, chipWarning, resolveColor } from './contrast';

/**
 * The background behind the block, as the canvas paints it: the chosen one or,
 * without one, the theme's. It is read again whenever the block or its preview
 * changes.
 *
 * @param {{ current: ?Element }} blockRef The block in the canvas.
 * @return {string} The color.
 */
function useCanvasBackground( blockRef ) {
	const [ background, setBackground ] = useState( backgroundOf( null ) );

	useEffect( () => {
		const element = blockRef.current;
		if ( ! element ) {
			return undefined;
		}
		const read = () => setBackground( backgroundOf( element ) );
		read();
		const { MutationObserver } = element.ownerDocument.defaultView;
		const observer = new MutationObserver( read );
		observer.observe( element, {
			attributes: true,
			childList: true,
			subtree: true,
		} );
		return () => observer.disconnect();
	}, [ blockRef ] );

	return background;
}

/**
 * A chosen color as the canvas resolves it, for the contrast warning (ADR 0119).
 *
 * @param {string}                value    Color as the attribute holds it.
 * @param {{ current: ?Element }} blockRef The block in the canvas.
 * @return {string|null} As resolveColor() gives it.
 */
function useResolvedColor( value, blockRef ) {
	const [ color, setColor ] = useState( '' );

	useEffect( () => {
		setColor( resolveColor( value, blockRef.current ) );
	}, [ value, blockRef ] );

	return color;
}

/**
 * The color of the «On Air» chip as one more item of the block color panel, as the
 * accent of the Radio Player block (ADR 0113). On WP 6.6 it sits with Text and
 * Background; newer WP moves those two to Typography and Background.
 *
 * @param {Object}                    props               Component props.
 * @param {string}                    props.onAirColor    Chip color, or empty for the red.
 * @param {( attrs: Object ) => void} props.setAttributes Updates block attributes.
 * @param {string}                    props.clientId      Block client ID.
 * @param {{ current: ?Element }}     props.blockRef      The block in the canvas, for the contrast warning.
 * @return {Element} Element to render.
 */
export default function ColorPanel( {
	onAirColor,
	setAttributes,
	clientId,
	blockRef,
} ) {
	const colorSettings = useMultipleOriginColorsAndGradients();
	const background = useCanvasBackground( blockRef );
	const chip = useResolvedColor( onAirColor, blockRef );

	return (
		<InspectorControls group="color">
			<ColorGradientSettingsDropdown
				__experimentalIsRenderedInSidebar
				settings={ [
					{
						label: _x( 'On Air', 'color', 'radio-player-page' ),
						colorValue: onAirColor || undefined,
						onColorChange: ( value ) =>
							setAttributes( { onAirColor: value || '' } ),
						clearable: true,
					},
				] }
				panelId={ clientId }
				{ ...colorSettings }
			/>
			{ /* Only for a chosen color: the red of the default is AX7, known and the same on every site with a light theme. */ }
			{ chip && chipWarning( { chip, background } ) && (
				<Notice status="warning" isDismissible={ false }>
					{
						/* translators: Warning in the block color panel. "On Air" is the label of the card and the On Air setting of this panel. */
						__(
							'This color combination may make the On Air label hard to read. Try using a different On Air or background color.',
							'radio-player-page'
						)
					}
				</Notice>
			) }
		</InspectorControls>
	);
}
