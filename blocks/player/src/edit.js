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

const blockName = metadata.name;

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
 * The preview is the server render; the view script does not hydrate it, so the
 * Play button does nothing in the editor (ADR 0096).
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
	const {
		stationId,
		stationIndex,
		showImage,
		showTitle,
		showLink,
		accentColor,
		onAirColor,
	} = attributes;
	const blockRef = useRef();
	const blockProps = useBlockProps( { ref: blockRef } );
	const stations = window.radplapagPlayerBlock?.stations || [];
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
	const showImageValue = showImage !== false;
	const showTitleValue = showTitle !== false;
	const showLinkValue = showLink !== false;

	return (
		<>
			<InspectorControls>
				<PanelBody
					title={ __( 'Radio Player settings', 'radio-player-page' ) }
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
							'Show station image',
							'radio-player-page'
						) }
						checked={ showImageValue }
						onChange={ ( value ) =>
							setAttributes( { showImage: value } )
						}
					/>
					<ToggleControl
						label={ __( 'Show station name', 'radio-player-page' ) }
						checked={ showTitleValue }
						onChange={ ( value ) =>
							setAttributes( { showTitle: value } )
						}
					/>
					<ToggleControl
						label={ __(
							'Show player page link',
							'radio-player-page'
						) }
						checked={ showLinkValue }
						onChange={ ( value ) =>
							setAttributes( { showLink: value } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<ColorPanel
				accentColor={ accentColor }
				onAirColor={ onAirColor }
				setAttributes={ setAttributes }
				clientId={ clientId }
				blockRef={ blockRef }
			/>
			<div { ...blockProps }>
				<ServerSideRender
					block={ blockName }
					className="wp-block-radplapag-player__preview"
					attributes={ {
						stationId,
						stationIndex,
						showImage: showImageValue,
						showTitle: showTitleValue,
						showLink: showLinkValue,
						accentColor,
						onAirColor,
					} }
				/>
			</div>
		</>
	);
}
