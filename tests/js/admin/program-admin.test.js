/**
 * External dependencies
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import jQuery from 'jquery';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The station meta box has the same image markup as the program one (two
// image wrappers: logo 401 and background 402) plus the welcome audio (403).
const META_BOX_HTML = readFileSync(
	resolve( __dirname, '../../fixtures/admin/station-meta-box.html' ),
	'utf8'
);

/**
 * A `wp.media` stand-in: records the frames it creates and lets the test pick
 * an attachment in the last one.
 *
 * @return {Function} `wp.media`, with `frames` (one per call).
 */
function fakeMedia() {
	const media = vi.fn( ( options ) => {
		let attachment = null;
		const listeners = { select: [], close: [] };
		const frame = {
			options,
			open: vi.fn(),
			on( event, callback ) {
				listeners[ event ].push( callback );
			},
			state: () => ( {
				get: () => ( {
					first: () => ( { toJSON: () => attachment } ),
				} ),
			} ),
			/**
			 * Picks an attachment, as the user does in the modal.
			 *
			 * @param {Object} picked Attachment JSON.
			 */
			select( picked ) {
				attachment = picked;
				listeners.select.forEach( ( callback ) => callback() );
			},

			/**
			 * Closes the modal, as WordPress does after a selection too.
			 */
			close() {
				listeners.close.forEach( ( callback ) => callback() );
			},
		};
		media.frames.push( frame );
		return frame;
	} );
	media.frames = [];
	return media;
}

/**
 * Core MediaElement stand-in: `wp.mediaelement.initialize()` wraps each
 * `.wp-audio-shortcode` in a `.mejs-container` and registers a player in
 * `window.mejs.players`; `wp.media.mixin` removes them as core does.
 *
 * @param {Object} wp `window.wp`, with a fake media.
 * @return {Object} The same `wp`, with `mediaelement` and `media.mixin`.
 */
function withMediaElement( wp ) {
	const players = {};
	let next = 0;
	globalThis.mejs = { players };
	wp.mediaelement = {
		initialize: vi.fn( () => {
			document
				.querySelectorAll( '.wp-audio-shortcode' )
				.forEach( ( node ) => {
					if ( node.closest( '.mejs-container' ) ) {
						return;
					}
					const container = document.createElement( 'div' );
					container.className = 'mejs-container';
					node.replaceWith( container );
					container.append( node );
					const id = `mep_${ next++ }`;
					players[ id ] = { id, node, container, pause: vi.fn() };
				} );
		} ),
	};
	wp.media.mixin = {
		removePlayer: vi.fn( ( player ) => {
			player.node.remove();
			delete players[ player.id ];
			player.container.remove();
		} ),
		removeAllPlayers() {
			Object.values( players ).forEach( ( player ) => {
				player.pause();
				this.removePlayer( player );
			} );
		},
	};
	return wp;
}

/**
 * Mounts the meta box and runs `admin/js/program-admin.js` with WordPress'
 * jQuery and the given `wp`, then waits for its `jQuery( fn )` callback.
 *
 * @param {Object} [globals]        Globals to replace; a key given as
 *                                  `undefined` leaves that global unset.
 * @param {Object} [globals.wp]     `window.wp` (default: with a fake media).
 * @param {*}      [globals.jQuery] `window.jQuery` (default: jQuery 3.7.1).
 * @return {Promise<Object>} Helpers bound to the mounted screen.
 */
async function mountProgramAdmin( globals = {} ) {
	const { wp, jQuery: $ } = {
		wp: { media: fakeMedia() },
		jQuery,
		...globals,
	};
	// Handlers are delegated from <body>, which outlives each test's markup.
	jQuery( document.body ).off();
	document.body.innerHTML = META_BOX_HTML;
	globalThis.jQuery = $;
	globalThis.wp = wp;
	vi.resetModules();
	await import( '../../../admin/js/program-admin.js' );
	// The script's ready callback was queued first, so it has run by now.
	await new Promise( ( done ) => jQuery( done ) );

	const wrappers = ( selector ) =>
		Array.from( document.querySelectorAll( selector ) );
	const [ logo, background ] = wrappers( '.radplapag-program-logo-wrapper' );
	const [ audio ] = wrappers( '.radplapag-station-audio-wrapper' );

	return {
		media: wp && wp.media,
		logo,
		background,
		audio,

		/**
		 * State of an image or audio wrapper.
		 *
		 * @param {HTMLElement} wrapper Wrapper element.
		 * @return {{id: string, preview: string, removeShown: boolean}} State.
		 */
		state( wrapper ) {
			const kind = wrapper.matches( '.radplapag-station-audio-wrapper' )
				? 'station-audio'
				: 'program-logo';
			return {
				id: wrapper.querySelector( `.radplapag-${ kind }-id` ).value,
				preview: wrapper
					.querySelector( `.radplapag-${ kind }-preview` )
					.innerHTML.trim(),
				removeShown:
					wrapper.querySelector( `.radplapag-${ kind }-remove` ).style
						.display !== 'none',
			};
		},

		/**
		 * URL the welcome audio preview keeps for the admin JS (ADR 0100).
		 *
		 * @return {string|null} `data-audio-url`, or null without it.
		 */
		audioUrl() {
			return document
				.querySelector( '.radplapag-station-audio-preview' )
				.getAttribute( 'data-audio-url' );
		},

		/**
		 * Clicks a button of a wrapper.
		 *
		 * @param {HTMLElement} wrapper Wrapper element.
		 * @param {string}      action  `select` or `remove`.
		 */
		click( wrapper, action ) {
			wrapper.querySelector( `[class*="-${ action }"]` ).click();
		},
	};
}

const ORIGIN = '{{ORIGIN}}';

afterEach( () => {
	delete globalThis.wp;
	delete globalThis.jQuery;
	delete globalThis.mejs;
} );

const HELLO = 'https://example.test/hello.mp3';

/**
 * The audio element of the preview (ADR 0100).
 *
 * @param {string} url Audio URL, as it is in the HTML.
 * @return {string} HTML.
 */
const audioHtml = ( url ) =>
	`<audio class="wp-audio-shortcode" controls="" preload="metadata" src="${ url }" style="width: 100%;"></audio>`;

describe( 'program-admin.js: image selector', () => {
	it( 'opens an image frame for one attachment', async () => {
		const screen = await mountProgramAdmin();

		screen.click( screen.background, 'select' );

		expect( screen.media ).toHaveBeenCalledTimes( 1 );
		expect( screen.media ).toHaveBeenCalledWith( {
			library: { type: 'image' },
			multiple: false,
		} );
		expect( screen.media.frames[ 0 ].open ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'fills the clicked wrapper with the medium size', async () => {
		const screen = await mountProgramAdmin();
		screen.click( screen.background, 'remove' );
		screen.click( screen.background, 'select' );

		screen.media.frames[ 0 ].select( {
			id: 501,
			url: 'https://example.test/full.jpg',
			sizes: { medium: { url: 'https://example.test/medium.jpg' } },
		} );

		expect( screen.state( screen.background ) ).toEqual( {
			id: '501',
			preview: '<img src="https://example.test/medium.jpg" alt="">',
			removeShown: true,
		} );
		expect( screen.state( screen.logo ).id ).toBe( '401' );
	} );

	it( 'falls back to the full URL without a medium size', async () => {
		const screen = await mountProgramAdmin();
		screen.click( screen.logo, 'select' );

		screen.media.frames[ 0 ].select( {
			id: 502,
			url: 'https://example.test/small.png',
			sizes: { thumbnail: { url: 'https://example.test/thumb.png' } },
		} );

		expect( screen.state( screen.logo ).preview ).toBe(
			'<img src="https://example.test/small.png" alt="">'
		);
	} );

	it( 'reuses one frame and fills the wrapper clicked last', async () => {
		const screen = await mountProgramAdmin();
		screen.click( screen.logo, 'select' );
		screen.click( screen.background, 'select' );

		screen.media.frames[ 0 ].select( {
			id: 503,
			url: 'https://example.test/bg.jpg',
		} );

		expect( screen.media ).toHaveBeenCalledTimes( 1 );
		expect( screen.media.frames[ 0 ].open ).toHaveBeenCalledTimes( 2 );
		expect( screen.state( screen.background ).id ).toBe( '503' );
		expect( screen.state( screen.logo ) ).toEqual( {
			id: '401',
			preview: `<img src="${ ORIGIN }/wp-content/uploads/logo.jpg" alt="">`,
			removeShown: true,
		} );
	} );

	it( 'removes the image of its own wrapper', async () => {
		const screen = await mountProgramAdmin();

		screen.click( screen.logo, 'remove' );

		expect( screen.state( screen.logo ) ).toEqual( {
			id: '',
			preview: '',
			removeShown: false,
		} );
		expect( screen.state( screen.background ).id ).toBe( '402' );
		expect( screen.media ).not.toHaveBeenCalled();
	} );
} );

describe( 'program-admin.js: welcome audio selector', () => {
	it( 'opens its own MP3-only audio frame and fills the preview (K37)', async () => {
		const screen = await mountProgramAdmin();
		screen.click( screen.logo, 'select' );
		screen.click( screen.audio, 'select' );

		screen.media.frames[ 1 ].select( { id: 504, url: HELLO } );

		expect( screen.media ).toHaveBeenCalledTimes( 2 );
		expect( screen.media.frames[ 1 ].options ).toEqual( {
			library: { type: 'audio/mpeg' },
			multiple: false,
		} );
		expect( screen.state( screen.audio ) ).toEqual( {
			id: '504',
			preview: audioHtml( HELLO ),
			removeShown: true,
		} );
		expect( screen.audioUrl() ).toBe( HELLO );
	} );

	it( 'turns the picked audio into a MediaElement player', async () => {
		const wp = withMediaElement( { media: fakeMedia() } );
		const screen = await mountProgramAdmin( { wp } );
		wp.mediaelement.initialize();
		screen.click( screen.audio, 'select' );

		screen.media.frames[ 0 ].select( { id: 504, url: HELLO } );

		expect( screen.state( screen.audio ).preview ).toBe(
			`<div class="mejs-container">${ audioHtml( HELLO ) }</div>`
		);
		expect( screen.audioUrl() ).toBe( HELLO );
		expect( wp.mediaelement.initialize ).toHaveBeenCalledTimes( 2 );
		expect( Object.keys( globalThis.mejs.players ) ).toEqual( [ 'mep_1' ] );
	} );

	it( 'pauses and removes the player it replaces', async () => {
		const wp = withMediaElement( { media: fakeMedia() } );
		const screen = await mountProgramAdmin( { wp } );
		wp.mediaelement.initialize();
		const before = globalThis.mejs.players.mep_0;
		screen.click( screen.audio, 'select' );

		screen.media.frames[ 0 ].select( { id: 504, url: HELLO } );

		expect( before.pause ).toHaveBeenCalledTimes( 1 );
		expect( wp.media.mixin.removePlayer ).toHaveBeenCalledWith( before );
		expect( document.querySelectorAll( '.mejs-container' ) ).toHaveLength(
			1
		);
	} );

	it( 'removes the audio', async () => {
		const screen = await mountProgramAdmin();

		screen.click( screen.audio, 'remove' );

		expect( screen.state( screen.audio ) ).toEqual( {
			id: '',
			preview: '',
			removeShown: false,
		} );
		expect( screen.audioUrl() ).toBeNull();
	} );

	it( 'pauses and removes the MediaElement player with the audio', async () => {
		const wp = withMediaElement( { media: fakeMedia() } );
		const screen = await mountProgramAdmin( { wp } );
		wp.mediaelement.initialize();
		const player = globalThis.mejs.players.mep_0;

		screen.click( screen.audio, 'remove' );

		expect( player.pause ).toHaveBeenCalledTimes( 1 );
		expect( wp.media.mixin.removePlayer ).toHaveBeenCalledWith( player );
		expect( screen.state( screen.audio ).preview ).toBe( '' );
		expect( globalThis.mejs.players ).toEqual( {} );
		expect( screen.audioUrl() ).toBeNull();
	} );
} );

describe( 'program-admin.js: welcome audio after the media library', () => {
	/**
	 * Mounts the screen with MediaElement, its player initialized as on page
	 * load, and opens the frame of the given wrapper.
	 *
	 * @param {string} opener `logo` or `audio`.
	 * @return {Promise<Object>} Screen helpers, with `wp`.
	 */
	async function openWithPlayer( opener ) {
		const wp = withMediaElement( { media: fakeMedia() } );
		const screen = await mountProgramAdmin( { wp } );
		wp.mediaelement.initialize();
		screen.click( screen[ opener ], 'select' );
		return { ...screen, wp };
	}

	it.each( [ 'logo', 'audio' ] )(
		'repaints the player that a click in the %s frame destroyed',
		async ( opener ) => {
			const screen = await openWithPlayer( opener );
			// Attachment details call removeAllPlayers() on any click.
			screen.wp.media.mixin.removeAllPlayers();

			screen.media.frames[ 0 ].close();

			expect( screen.state( screen.audio ).preview ).toBe(
				`<div class="mejs-container">${ audioHtml(
					`${ ORIGIN }/wp-content/uploads/intro.mp3`
				) }</div>`
			);
			expect( Object.keys( globalThis.mejs.players ) ).toHaveLength( 1 );
		}
	);

	it( 'keeps a live player as it is', async () => {
		const screen = await openWithPlayer( 'logo' );
		const player = globalThis.mejs.players.mep_0;

		screen.media.frames[ 0 ].close();

		expect( globalThis.mejs.players ).toEqual( { mep_0: player } );
		expect( screen.wp.mediaelement.initialize ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'keeps the picked audio after the frame closes', async () => {
		const screen = await openWithPlayer( 'audio' );
		screen.wp.media.mixin.removeAllPlayers();
		screen.media.frames[ 0 ].select( { id: 504, url: HELLO } );

		screen.media.frames[ 0 ].close();

		expect( screen.state( screen.audio ).preview ).toBe(
			`<div class="mejs-container">${ audioHtml( HELLO ) }</div>`
		);
	} );

	it( 'leaves the preview empty without an audio', async () => {
		const screen = await openWithPlayer( 'logo' );
		screen.click( screen.audio, 'remove' );
		screen.click( screen.logo, 'select' );

		screen.media.frames[ 0 ].close();

		expect( screen.state( screen.audio ).preview ).toBe( '' );
		expect( screen.audioUrl() ).toBeNull();
	} );
} );

describe( 'program-admin.js: missing globals', () => {
	it.each( [
		[ 'wp', { wp: undefined } ],
		[ 'wp.media', { wp: {} } ],
		[ 'jQuery', { jQuery: undefined } ],
	] )( 'binds nothing without %s', async ( _t, globals ) => {
		const screen = await mountProgramAdmin( globals );

		screen.click( screen.logo, 'remove' );

		expect( screen.state( screen.logo ).id ).toBe( '401' );
	} );
} );
