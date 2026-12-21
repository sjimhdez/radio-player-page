import { useBlockProps, InspectorControls } from '@wordpress/block-editor';
import {
	Notice,
	SelectControl,
	PanelBody,
	ToggleControl,
} from '@wordpress/components';
import { useRef } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import ServerSideRender from '@wordpress/server-side-render';

import ColorPanel from './color-panel';
import metadata from '../block.json';
import './editor.scss';

const blockName = metadata.name;

/** Heading levels the block can print; the front end falls back to 2. */
const HEADING_LEVELS = [ 2, 3, 4, 5, 6 ];

/**
 * Label of a station in the select.
 *
 * @param {Object} station Editor data of the station.
 * @param {number} index   Its position in the list.
 * @return {string} The label.
 */
function stationLabel( station, index ) {
	return (
		station.label ||
		__( 'Radio Station', 'radio-player-page' ) + ' ' + ( index + 1 )
	);
}

/**
 * The edit function describes the structure of the block in the context of the editor.
 *
 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-edit-save/#edit
 *
 * @param {Object}                    props               Block props.
 * @param {Object}                    props.attributes    Block attributes.
 * @param {( attrs: Object ) => void} props.setAttributes Updates block attributes.
 * @param {string}                    props.clientId      Block client ID.
 * @return {Element} Element to render.
 */
export default function Edit( { attributes, setAttributes, clientId } ) {
	const { stationId, stationIndex, showLogo, headingLevel, onAirColor } =
		attributes;
	const blockRef = useRef();
	const blockProps = useBlockProps( { ref: blockRef } );
	const stations = window.radplapagNowPlayingBlock?.stations || [];
	// The station the front end shows: by ID, or by position without one.
	const resolvedIndex =
		stationId > 0
			? stations.findIndex(
					( station ) => Number( station.id ) === stationId
				)
			: stationIndex;
	const resolved = stations[ resolvedIndex ];
	const isMissing = stations.length > 0 && ! resolved;
	const options =
		stations.length === 0
			? [
					{
						label: __(
							'No published radio stations',
							'radio-player-page'
						),
						value: '',
					},
				]
			: stations.map( ( station, index ) => ( {
					label: stationLabel( station, index ),
					value: String( station.id ),
				} ) );
	if ( stations.length > 0 && ! ( stationId > 0 && resolved ) ) {
		options.unshift( {
			label: __( 'Select a radio station', 'radio-player-page' ),
			value: '',
		} );
	}
	const help =
		stationId > 0 || ! resolved
			? undefined
			: sprintf(
					/* translators: %s: Radio station title. */
					__(
						'Showing “%s” because of its position in the list of radio stations. Select it to keep this station if the list changes.',
						'radio-player-page'
					),
					stationLabel( resolved, resolvedIndex )
				);
	const showLogoValue = showLogo !== false;
	// What the front end prints: 2 outside 2-6.
	const headingLevelValue = HEADING_LEVELS.includes( headingLevel )
		? headingLevel
		: 2;

	return (
		<>
			<InspectorControls>
				<PanelBody
					title={ __( 'On Air settings', 'radio-player-page' ) }
					initialOpen={ true }
				>
					{ isMissing && (
						<Notice status="warning" isDismissible={ false }>
							{ __(
								'This radio station no longer exists or is not published. Choose another one.',
								'radio-player-page'
							) }
						</Notice>
					) }
					<SelectControl
						label={ __( 'Radio station', 'radio-player-page' ) }
						value={
							stationId > 0 && resolved ? String( stationId ) : ''
						}
						options={ options }
						help={ help }
						onChange={ ( value ) => {
							const id = parseInt( value, 10 );
							const index = stations.findIndex(
								( station ) => Number( station.id ) === id
							);
							if ( index >= 0 ) {
								setAttributes( {
									stationId: id,
									stationIndex: index,
								} );
							}
						} }
					/>
					<ToggleControl
						label={ __(
							'Show radio show image',
							'radio-player-page'
						) }
						checked={ showLogoValue }
						onChange={ ( value ) =>
							setAttributes( { showLogo: value } )
						}
					/>
					<SelectControl
						label={ __( 'Heading level', 'radio-player-page' ) }
						value={ String( headingLevelValue ) }
						options={ HEADING_LEVELS.map( ( level ) => ( {
							label: `H${ level }`,
							value: String( level ),
						} ) ) }
						onChange={ ( value ) =>
							setAttributes( {
								headingLevel: parseInt( value, 10 ),
							} )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<ColorPanel
				onAirColor={ onAirColor }
				setAttributes={ setAttributes }
				clientId={ clientId }
				blockRef={ blockRef }
			/>
			<div { ...blockProps }>
				<ServerSideRender
					block={ blockName }
					className="wp-block-radplapag-now-playing__preview"
					attributes={ {
						stationId,
						stationIndex,
						showLogo: showLogoValue,
						headingLevel: headingLevelValue,
						onAirColor,
					} }
				/>
			</div>
		</>
	);
}
