/**
 * View script module of the Radio Player block (ADR 0096): the Interactivity API
 * store of the radplapag/player cards.
 *
 * @package
 * @since 3.8.0
 */

import { getContext, store } from '@wordpress/interactivity';

import { createPlayerController } from './controller';
import { createMinuteTicker } from 'src/core/clock/minute-ticker';
import {
	createPlayerStore,
	NAMESPACE,
	type CardContext,
	type Texts,
} from './store';

const { state } = store(
	NAMESPACE,
	createPlayerStore( {
		getContext: () => getContext< CardContext >(),
		getTexts: () => texts(),
		ticker: createMinuteTicker(),
		createAudio: () => new Audio(),
		createController: ( audio, streamUrl ) =>
			createPlayerController( {
				audio,
				streamUrl,
				platform: {
					userAgent: navigator.userAgent,
					maxTouchPoints: navigator.maxTouchPoints,
				},
			} ),
		mediaSession:
			'mediaSession' in navigator
				? {
						session: navigator.mediaSession,
						createMetadata: ( init ) => new MediaMetadata( init ),
					}
				: null,
	} )
);

/**
 * The texts of the front, which come from the server (wp_interactivity_state() in
 * render.php)
 *
 * @return The texts.
 */
function texts(): Texts {
	return ( state as typeof state & { texts: Texts } ).texts;
}
