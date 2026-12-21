import {
	InspectorControls,
	// The control core uses for its own block colors; no stable API puts an item in the color panel (ADR 0096).
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalColorGradientSettingsDropdown as ColorGradientSettingsDropdown,
	// The palettes of the theme, the default and the user, as core's color panel shows them (ADR 0096).
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalUseMultipleOriginColorsAndGradients as useMultipleOriginColorsAndGradients,
} from '@wordpress/block-editor';
import { _x } from '@wordpress/i18n';

/**
 * The accent of the card as one more item of the block color panel. On WP 6.6 it
 * sits with Text and Background; newer WP moves those two to Typography and
 * Background, and the color panel only keeps the accent.
 *
 * @param {Object}                    props               Component props.
 * @param {string}                    props.accentColor   Hex accent, or empty for the one of the color scheme.
 * @param {( attrs: Object ) => void} props.setAttributes Updates block attributes.
 * @param {string}                    props.clientId      Block client ID.
 * @return {Element} Element to render.
 */
export default function ColorPanel( { accentColor, setAttributes, clientId } ) {
	const colorSettings = useMultipleOriginColorsAndGradients();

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
				] }
				panelId={ clientId }
				{ ...colorSettings }
			/>
		</InspectorControls>
	);
}
