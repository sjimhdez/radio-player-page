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

import { accentOf, backgroundOf, buttonWarning, chipWarning } from './contrast';

/**
 * The background behind the card and its accent, as the canvas paints them. They
 * are read again whenever the block or its preview changes: the accent of the
 * color scheme only comes with the server render.
 *
 * @param {{ current: ?Element }} blockRef The block in the canvas.
 * @return {{ background: string, accent: ?string }} The colors.
 */
function useCanvasColors( blockRef ) {
	const [ colors, setColors ] = useState( {
		background: backgroundOf( null ),
		accent: null,
	} );

	useEffect( () => {
		const element = blockRef.current;
		if ( ! element ) {
			return undefined;
		}
		const read = () => {
			const background = backgroundOf( element );
			const accent = accentOf( element );
			setColors( ( previous ) =>
				previous.background === background && previous.accent === accent
					? previous
					: { background, accent }
			);
		};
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

	return colors;
}

/**
 * The accent of the card and the color of the «On Air» chip as more items of the
 * block color panel. On WP 6.6 they sit with Text and Background; newer WP moves
 * those two to Typography and Background, and the color panel only keeps these.
 *
 * @param {Object}                    props               Component props.
 * @param {string}                    props.accentColor   Hex accent, or empty for the one of the color scheme.
 * @param {string}                    props.onAirColor    Hex chip color, or empty for the red (ADR 0113).
 * @param {( attrs: Object ) => void} props.setAttributes Updates block attributes.
 * @param {string}                    props.clientId      Block client ID.
 * @param {{ current: ?Element }}     props.blockRef      The block in the canvas, for the contrast warnings.
 * @return {Element} Element to render.
 */
export default function ColorPanel( {
	accentColor,
	onAirColor,
	setAttributes,
	clientId,
	blockRef,
} ) {
	const colorSettings = useMultipleOriginColorsAndGradients();
	const { background, accent } = useCanvasColors( blockRef );

	return (
		<InspectorControls group="color">
			<ColorGradientSettingsDropdown
				__experimentalIsRenderedInSidebar
				settings={ [
					{
						label: _x( 'Accent', 'color', 'radio-player-page' ),
						colorValue: accentColor || undefined,
						onColorChange: ( value ) =>
							setAttributes( { accentColor: value || '' } ),
						clearable: true,
					},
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
			{ chipWarning( { chip: onAirColor, background } ) && (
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
			{ buttonWarning( { accent, background } ) && (
				<Notice status="warning" isDismissible={ false }>
					{
						/* translators: Warning in the block color panel. "Play button" is the round button of the player card; "Accent" is the setting of this panel. */
						__(
							'This color combination may make the Play button hard to see. Try using a different Accent or background color.',
							'radio-player-page'
						)
					}
				</Notice>
			) }
		</InspectorControls>
	);
}
