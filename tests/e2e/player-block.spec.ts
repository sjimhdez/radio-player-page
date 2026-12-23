import type { Locator, Page, Request } from '@playwright/test';
import { expect, test } from './fixtures';
import { readSeed, type SeedUrlKey } from './seed';
import { shiftDate } from './support/clock';

/**
 * The player block (spec 0036): a card on any page that plays the live stream
 * of its station with the protocols of the player, the retry without
 * `crossOrigin` (ADR 0033), the reload of the live stream (ADR 0032) and the
 * reconnection of ADR 0061, without the player and its globals (ADR 0096).
 *
 * The view script creates its `<audio>` out of the DOM: an init script wraps
 * `window.Audio` to keep each element it creates in `window.e2eAudios`.
 */

const PLAY_ERROR = 'Unable to play the stream. Try again later.';

/** The lazy chunks of the view script, by library. */
const CHUNKS = {
	hls: /\/blocks\/player\/build\/chunks\/hls\.js$/,
	dash: /\/blocks\/player\/build\/chunks\/dash\.js$/,
};

declare global {
	interface Window {
		/** Every `<audio>` the page created with `new Audio()`, in order. */
		e2eAudios: HTMLAudioElement[];
	}
}

/**
 * Opens a page with player blocks, keeping the `<audio>` elements they create.
 *
 * @param page Page.
 * @param key  Seeded page.
 */
async function openBlockPage( page: Page, key: SeedUrlKey ) {
	await page.addInitScript( () => {
		const Original = window.Audio;
		window.e2eAudios = [];
		window.Audio = class extends Original {
			constructor( src?: string ) {
				super( src );
				window.e2eAudios.push( this );
			}
		} as typeof Audio;
	} );
	await page.goto( readSeed().urls[ key ] );
}

/**
 * The card of the nth player block of the page.
 *
 * @param page  Page with player blocks.
 * @param index Position of the block.
 */
function card( page: Page, index = 0 ) {
	const root = page.locator( '.wp-block-radplapag-player' ).nth( index );
	return {
		root,
		button: root.locator( '.wp-block-radplapag-player__button' ),
		status: root.getByRole( 'status' ),
	};
}

/**
 * Whether an element shows to the eye: the status region stays in the
 * accessibility tree, hidden in a box of 1 × 1 px but for an error (ADR 0099).
 *
 * @param locator The element.
 */
async function showsToTheEye( locator: Locator ) {
	const box = await locator.boundingBox();
	return !! box && box.width > 1 && box.height > 1;
}

/**
 * The state of the nth `<audio>` the page created.
 *
 * @param page  Page with player blocks.
 * @param index Position of the element.
 */
function audioState( page: Page, index = 0 ) {
	return page.evaluate( ( at ) => {
		const audio = window.e2eAudios[ at ];
		if ( ! audio ) {
			throw new Error( `no <audio> number ${ at }` );
		}
		return {
			src: audio.src,
			currentSrc: audio.currentSrc,
			crossOrigin: audio.crossOrigin,
			paused: audio.paused,
			currentTime: audio.currentTime,
		};
	}, index );
}

/**
 * Resolves once the nth `<audio>` plays and its time has gone past 0.5 s.
 *
 * @param page  Page with player blocks.
 * @param index Position of the element.
 */
async function waitForPlayback( page: Page, index = 0 ) {
	await expect
		.poll( async () => {
			const state = await audioState( page, index );
			return ! state.paused && state.currentTime > 0.5;
		} )
		.toBe( true );
}

/**
 * Collects which of the `hls.js` and `dashjs` chunks the page requests.
 *
 * @param page Page.
 */
function recordChunks( page: Page ) {
	const requested = new Set< keyof typeof CHUNKS >();
	page.on( 'request', ( request: Request ) => {
		const { pathname } = new URL( request.url() );
		for ( const [ name, pattern ] of Object.entries( CHUNKS ) ) {
			if ( pattern.test( pathname ) ) {
				requested.add( name as keyof typeof CHUNKS );
			}
		}
	} );
	return requested;
}

test.describe( 'player block: protocols', () => {
	for ( const key of [
		'player-block-live',
		'player-block-ogg',
		'player-block-hls',
		'player-block-dash',
	] as const ) {
		test( `plays the stream of ${ key }`, async ( { page } ) => {
			await openBlockPage( page, key );
			const { button } = card( page );

			await button.click();

			await waitForPlayback( page );
			await expect( button ).toHaveAttribute( 'aria-label', 'Pause' );
		} );
	}

	test( 'requests neither hls.js nor dashjs for MP3', async ( { page } ) => {
		const chunks = recordChunks( page );
		await openBlockPage( page, 'player-block-live' );

		await card( page ).button.click();
		await waitForPlayback( page );

		expect( [ ...chunks ] ).toEqual( [] );
	} );

	test( 'requests only hls.js for HLS, on Play', async ( { page } ) => {
		const chunks = recordChunks( page );
		await openBlockPage( page, 'player-block-hls' );
		await page.waitForLoadState( 'networkidle' );
		expect( [ ...chunks ] ).toEqual( [] );

		await card( page ).button.click();
		await waitForPlayback( page );

		expect( [ ...chunks ] ).toEqual( [ 'hls' ] );
	} );

	test( 'requests only dashjs for DASH', async ( { page } ) => {
		const chunks = recordChunks( page );
		await openBlockPage( page, 'player-block-dash' );

		await card( page ).button.click();
		await waitForPlayback( page );

		expect( [ ...chunks ] ).toEqual( [ 'dash' ] );
	} );
} );

test.describe( 'player block: crossOrigin (ADR 0004, 0033)', () => {
	test( 'sets crossOrigin anonymous on a direct MP3 source', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'player-block-live' );

		await card( page ).button.click();
		await waitForPlayback( page );

		expect( ( await audioState( page ) ).crossOrigin ).toBe( 'anonymous' );
	} );

	test( 'leaves crossOrigin unset on the hls.js path', async ( { page } ) => {
		await openBlockPage( page, 'player-block-hls' );

		await card( page ).button.click();
		await waitForPlayback( page );

		// In WebKit, hls.js attaches ManagedMediaSource through a <source> child:
		// audio.src stays empty and the blob is only in currentSrc.
		const state = await audioState( page );
		expect( state.currentSrc ).toMatch( /^blob:/ );
		expect( state.crossOrigin ).toBeNull();
	} );

	test( 'plays an MP3 without CORS by retrying without crossOrigin', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'player-block-nocors-mp3' );
		const { button, status } = card( page );

		await button.click();
		await waitForPlayback( page );

		expect( ( await audioState( page ) ).crossOrigin ).toBeNull();
		await expect( status ).toHaveText( '' );
	} );

	test( 'does not play HLS without CORS and says the error', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'player-block-nocors-hls' );
		const { button, status } = card( page );

		await button.click();

		await expect( status ).toHaveText( PLAY_ERROR );
		await expect( button ).toHaveAttribute( 'aria-label', 'Play' );
	} );

	test( 'says the error for a broken MP3', async ( { page } ) => {
		await openBlockPage( page, 'player-block-broken-mp3' );
		const { button, status } = card( page );

		await button.click();

		await expect( status ).toHaveText( PLAY_ERROR );
	} );
} );

/**
 * Counts the requests the page makes to a media path.
 *
 * @param page Page.
 * @param path Media path (`/live.mp3`).
 */
function countRequests( page: Page, path: string ) {
	const requests: Array< string | null > = [];
	page.on( 'request', ( request: Request ) => {
		if ( new URL( request.url() ).pathname === path ) {
			requests.push( request.headers().range ?? null );
		}
	} );
	return requests;
}

test.describe( 'player block: states', () => {
	test( 'is busy and says "Connecting..." until the stream plays, keeping the focus', async ( {
		page,
	} ) => {
		let release = () => {};
		const held = new Promise< void >( ( resolve ) => {
			release = resolve;
		} );
		await page.route( '**/live.mp3', async ( route ) => {
			await held;
			await route.continue();
		} );
		await openBlockPage( page, 'player-block-live' );
		const { button, status } = card( page );

		// From the keyboard: WebKit does not focus a button on a click, as Safari.
		await button.focus();
		await page.keyboard.press( 'Enter' );

		await expect( button ).toHaveAttribute( 'aria-busy', 'true' );
		await expect( button ).toHaveClass( /is-connecting/ );
		await expect( button ).toHaveAttribute( 'aria-label', 'Pause' );
		await expect( status ).toHaveText( 'Connecting...' );
		// The button shows it; the status region only says it.
		expect( await showsToTheEye( status ) ).toBe( false );
		await expect( button ).toBeFocused();

		release();
		await waitForPlayback( page );
		await expect( button ).toHaveAttribute( 'aria-busy', 'false' );
		await expect( button ).toHaveClass( /is-playing/ );
		await expect( status ).toHaveText( '' );
		await expect( button ).toBeFocused();
	} );

	test( 'pauses from the keyboard and keeps the focus', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'player-block-live' );
		const { button } = card( page );
		await button.focus();
		await page.keyboard.press( 'Enter' );
		await waitForPlayback( page );

		await page.keyboard.press( 'Space' );

		await expect( button ).toHaveAttribute( 'aria-label', 'Play' );
		await expect( button ).not.toHaveClass( /is-playing/ );
		expect( ( await audioState( page ) ).paused ).toBe( true );
		await expect( button ).toBeFocused();
	} );

	// In error the button says Play, so the UI cannot pause it: that a pause keeps
	// the error is covered by the unit tests of the controller and the store.
	test( 'keeps saying the error once it stops', async ( { page } ) => {
		await openBlockPage( page, 'player-block-broken-mp3' );
		const { button, status } = card( page );

		await button.click();
		await expect( status ).toHaveText( PLAY_ERROR );
		expect( await showsToTheEye( status ) ).toBe( true );
		await page.waitForTimeout( 1000 );

		await expect( status ).toHaveText( PLAY_ERROR );
		await expect( button ).toHaveAttribute( 'aria-label', 'Play' );
		await expect( button ).toHaveAttribute( 'aria-busy', 'false' );
	} );
} );

test.describe( 'player block: live stream (ADR 0032, 0061)', () => {
	test( 'reloads the live MP3 after Pause and Play', async ( { page } ) => {
		const requests = countRequests( page, '/live.mp3' );
		await openBlockPage( page, 'player-block-live' );
		const { button } = card( page );
		await button.click();
		await waitForPlayback( page );
		const before = requests.length;

		await button.click();
		await button.click();
		await waitForPlayback( page );

		expect( requests.length ).toBeGreaterThan( before );
	} );

	test( 'reconnects when the stream is cut, saying "Connecting..."', async ( {
		page,
		browserName,
	} ) => {
		test.skip(
			browserName === 'webkit' && process.platform === 'linux',
			'WebKitGTK fails with a network error instead (C8)'
		);
		test.setTimeout( 60000 );
		const requests = countRequests( page, '/cut.mp3' );
		await openBlockPage( page, 'player-block-cut' );
		const { button, status } = card( page );

		await button.click();
		await waitForPlayback( page );
		const loads = requests.length;

		await expect( status ).toHaveText( 'Connecting...', {
			timeout: 20000,
		} );
		await expect
			.poll( () => requests.length, { timeout: 20000 } )
			.toBeGreaterThan( loads );
		await expect( button ).toHaveClass( /is-playing/, { timeout: 20000 } );
		await expect( status ).toHaveText( '' );
	} );
} );

test.describe( 'player block: two blocks on a page', () => {
	test( 'pauses the block that plays when the other one starts', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'player-block-two' );
		const first = card( page, 0 );
		const second = card( page, 1 );

		await first.button.click();
		await waitForPlayback( page, 0 );
		await second.button.click();
		await waitForPlayback( page, 1 );

		expect( ( await audioState( page, 0 ) ).paused ).toBe( true );
		await expect( first.button ).toHaveAttribute( 'aria-label', 'Play' );
		await expect( second.button ).toHaveAttribute( 'aria-label', 'Pause' );
	} );

	test( 'describes each Play button with its own station name', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'player-block-two' );

		await expect(
			page.getByRole( 'button', {
				name: 'Play',
				description: 'E2E Live',
			} )
		).toHaveCount( 1 );
		await expect(
			page.getByRole( 'button', { name: 'Play', description: 'E2E HLS' } )
		).toHaveCount( 1 );
	} );
} );

/** The action handlers the page set, by action (the last one set). */
type Handlers = Partial<
	Record< MediaSessionAction, MediaSessionActionHandler | null >
>;

test.describe( 'player block: Media Session', () => {
	test.beforeEach( async ( { page } ) => {
		await page.addInitScript( () => {
			const handlers: Handlers = {};
			// On the prototype: WebKit ignores an own property on navigator.mediaSession.
			const { setActionHandler } = MediaSession.prototype;
			MediaSession.prototype.setActionHandler = function (
				action,
				handler
			) {
				handlers[ action ] = handler;
				setActionHandler.call( this, action, handler );
			};
			Object.assign( window, { mediaSessionHandlers: handlers } );
		} );
		await openBlockPage( page, 'player-block-mp3' );
		await card( page ).button.click();
		await waitForPlayback( page );
	} );

	/**
	 * Calls the captured handler of `action`, as the system controls would.
	 *
	 * @param page   Page with the block.
	 * @param action `play` or `pause`.
	 */
	const runHandler = ( page: Page, action: 'play' | 'pause' ) =>
		page.evaluate( ( name ) => {
			const handler = (
				window as unknown as { mediaSessionHandlers: Handlers }
			 ).mediaSessionHandlers[ name ];
			if ( ! handler ) {
				throw new Error( `no ${ name } handler` );
			}
			handler( { action: name } );
		}, action );

	test( 'sends the station name and its logo, and says it plays', async ( {
		page,
	} ) => {
		const session = await page.evaluate( () => ( {
			title: navigator.mediaSession.metadata?.title,
			artwork: navigator.mediaSession.metadata?.artwork.map(
				( { src, sizes } ) => ( { src, sizes } )
			),
			state: navigator.mediaSession.playbackState,
		} ) );

		expect( session.title ).toBe( 'E2E MP3' );
		expect( session.artwork ).toHaveLength( 6 );
		expect( session.artwork?.[ 0 ].src ).toMatch( /\.jpg$/ );
		expect( session.state ).toBe( 'playing' );
	} );

	test( 'pauses and plays the block from the handlers', async ( {
		page,
	} ) => {
		const { button } = card( page );

		await runHandler( page, 'pause' );
		await expect( button ).toHaveAttribute( 'aria-label', 'Play' );
		expect(
			await page.evaluate( () => navigator.mediaSession.playbackState )
		).toBe( 'paused' );

		await runHandler( page, 'play' );
		await waitForPlayback( page );
		await expect( button ).toHaveAttribute( 'aria-label', 'Pause' );
	} );
} );

test.describe( 'player block: accessibility', () => {
	test( 'has a target of at least 24 × 24 px and a visible focus', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'player-block-live' );
		const { button } = card( page );

		const box = await button.boundingBox();
		expect( box?.width ).toBeGreaterThanOrEqual( 24 );
		expect( box?.height ).toBeGreaterThanOrEqual( 24 );

		// Focused without a click (Safari's WebKit does not tab to buttons by default).
		await button.focus();
		await expect( button ).toBeFocused();
		const outline = await button.evaluate( ( element ) => {
			const style = getComputedStyle( element );
			return { style: style.outlineStyle, width: style.outlineWidth };
		} );
		expect( outline ).toEqual( { style: 'solid', width: '2px' } );
	} );

	test( 'links to the player page with an icon that has a name, a target of at least 24 × 24 px and a visible focus', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'player-block-live' );
		const { root, button } = card( page );
		const link = root.getByRole( 'link', {
			name: 'Open player page (opens in a new tab)',
			exact: true,
		} );

		await expect( link ).toHaveAttribute( 'target', '_blank' );
		// Painted where the browser has the mask, as Chromium and WebKit here.
		await expect(
			link.locator( '.wp-block-radplapag-player__link-icon' )
		).not.toHaveCSS( 'background-color', 'rgba(0, 0, 0, 0)' );
		await expect( link ).toHaveText(
			'Open player page (opens in a new tab)'
		);
		expect( await showsToTheEye( link.locator( 'span' ).last() ) ).toBe(
			false
		);
		const box = await link.boundingBox();
		expect( box?.width ).toBeGreaterThanOrEqual( 24 );
		expect( box?.height ).toBeGreaterThanOrEqual( 24 );

		// The link comes right after the button, so the focus goes from one to the
		// other; WebKit does not tab to links by default, as Safari.
		expect(
			await button.evaluate(
				( element ) =>
					element.nextElementSibling?.classList.contains(
						'wp-block-radplapag-player__link'
					) ?? false
			)
		).toBe( true );
		await link.focus();
		await expect( link ).toBeFocused();
		const outline = await link.evaluate( ( element ) => {
			const style = getComputedStyle( element );
			return { style: style.outlineStyle, width: style.outlineWidth };
		} );
		expect( outline ).toEqual( { style: 'solid', width: '2px' } );
	} );

	test( 'does not animate the indicators with prefers-reduced-motion', async ( {
		page,
	} ) => {
		await page.emulateMedia( { reducedMotion: 'reduce' } );
		let release = () => {};
		const held = new Promise< void >( ( resolve ) => {
			release = resolve;
		} );
		await page.route( '**/live.mp3', async ( route ) => {
			await held;
			await route.continue();
		} );
		await openBlockPage( page, 'player-block-live' );
		const { button } = card( page );
		/**
		 * The animation of a pseudo-element of the button.
		 *
		 * @param pseudo `::before` (playing) or `::after` (connecting).
		 */
		const animation = ( pseudo: string ) =>
			button.evaluate(
				( element, which ) =>
					getComputedStyle( element, which ).animationName,
				pseudo
			);

		await button.click();
		await expect( button ).toHaveClass( /is-connecting/ );
		expect( await animation( '::after' ) ).toBe( 'none' );

		release();
		await expect( button ).toHaveClass( /is-playing/ );
		expect( await animation( '::before' ) ).toBe( 'none' );
	} );

	// ADR 0107: the hovers fade without the preference and change at once with it.
	test( 'does not fade the hovers with prefers-reduced-motion', async ( {
		page,
	} ) => {
		await page.emulateMedia( { reducedMotion: 'reduce' } );
		await openBlockPage( page, 'player-block-mp3' );
		const durations = await card( page ).root.evaluate( ( element ) => {
			const of = ( part: string, pseudo?: string ) =>
				getComputedStyle(
					element.querySelector(
						`.wp-block-radplapag-player__${ part }`
					)!,
					pseudo
				).transitionDuration;
			return [
				of( 'button' ),
				of( 'link' ),
				of( 'image-icon' ),
				of( 'image-icon', '::after' ),
			];
		} );
		expect( durations ).toEqual( [ '0s', '0s', '0s', '0s' ] );
	} );

	test( 'animates the indicators without the preference', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'player-block-live' );
		const { button } = card( page );

		await button.click();
		await expect( button ).toHaveClass( /is-playing/ );

		expect(
			await button.evaluate(
				( element ) =>
					getComputedStyle( element, '::before' ).animationName
			)
		).toBe( 'radplapag-player-pulse' );
	} );
} );

// E2E MP3 has the grid of docs/known-issues.md in Asia/Kolkata (+5:30): on
// Monday, A from 06:00 to 10:00 and B (a rerun) to 14:00; E on Sunday from
// 23:55 to 00:30. Each case starts 2 s before a minute and waits for the real
// tick of the next one. The server printed the radio show of its own time, as
// a cached page would; the card shows the one of the browser.
test.describe( 'player block: radio show on air', () => {
	const cases: Array< [ string, string, string, string ] > = [
		[
			'Monday 09:59:58',
			'2026-11-30T04:29:58Z',
			'ON AIR E2E Program A',
			'ON AIR E2E Program B (Rerun)',
		],
		[
			'Monday 13:59:58',
			'2026-11-30T08:29:58Z',
			'ON AIR E2E Program B (Rerun)',
			'',
		],
		[
			'Sunday 23:54:58, a slot that crosses midnight',
			'2026-11-29T18:24:58Z',
			'',
			'ON AIR E2E Program E',
		],
	];

	for ( const [ name, time, before, after ] of cases ) {
		test( `follows the clock of the browser without reloading: ${ name }`, async ( {
			page,
		} ) => {
			await shiftDate( page, time );
			await openBlockPage( page, 'player-block-mp3' );
			const onAir = card( page ).root.locator(
				'.wp-block-radplapag-player__on-air'
			);

			await expect( onAir ).toHaveText( before, {
				useInnerText: true,
				timeout: 1500,
			} );
			await expect( onAir ).toHaveText( after, {
				useInnerText: true,
				timeout: 5000,
			} );
		} );
	}

	// A theme that gives span a display wins over the hidden attribute of the
	// browser; the parts of the line stay hidden.
	for ( const [ name, time, text ] of [
		[ 'no radio show', '2026-11-30T08:31:00Z', '' ],
		[ 'no rerun', '2026-11-30T04:00:00Z', 'ON AIR E2E Program A' ],
	] ) {
		test( `keeps the hidden parts of the line hidden with a theme that styles span: ${ name }`, async ( {
			page,
		} ) => {
			await shiftDate( page, time );
			await openBlockPage( page, 'player-block-mp3' );
			await page.addStyleTag( {
				content: 'body span { display: inline-block; }',
			} );

			await expect(
				card( page ).root.locator(
					'.wp-block-radplapag-player__on-air'
				)
			).toHaveText( text, { useInnerText: true } );
		} );
	}
} );

// The card design of the user's visual review (ADR 0099): the vertical card is
// at most 320px wide with the image across its content, and the «On Air» chip
// stands about 0.5rem from the name of the radio show. The block is vertical
// without a class and with the vertical one; horizontal only with its own (ADR 0102).
test.describe( 'player block: card design', () => {
	for ( const slug of [
		'player-block-mp3',
		'player-block-vertical',
	] as const ) {
		test( `keeps the vertical card at most 320px wide, with a square image across its content: ${ slug }`, async ( {
			page,
		} ) => {
			await page.setViewportSize( { width: 1280, height: 900 } );
			await openBlockPage( page, slug );
			const { root } = card( page );

			const sizes = await root.evaluate( ( element ) => {
				const style = getComputedStyle( element );
				const content =
					element.clientWidth -
					parseFloat( style.paddingLeft ) -
					parseFloat( style.paddingRight );
				const image = element
					.querySelector( 'img' )!
					.getBoundingClientRect();
				return {
					card: element.getBoundingClientRect().width,
					content,
					image: { width: image.width, height: image.height },
				};
			} );
			expect( sizes.card ).toBeLessThanOrEqual( 320 );
			expect( sizes.image.width ).toBeCloseTo( sizes.content, 0 );
			expect( sizes.image.height ).toBeCloseTo( sizes.image.width, 0 );
		} );

		// Twenty Twenty sets html { font-size: 62.5% } and caps the children of the
		// content with a long selector; the card keeps its sizes and its 320px.
		test( `keeps its sizes and the vertical width with a theme that changes the rem and caps the content: ${ slug }`, async ( {
			page,
		} ) => {
			await page.setViewportSize( { width: 1280, height: 900 } );
			await openBlockPage( page, slug );
			await page.addStyleTag( {
				content:
					'html { font-size: 62.5%; } body *:not(.alignwide):not(.alignfull):not(.alignleft):not(.alignright):not(.a):not(.b) { max-width: 580px; }',
			} );
			const { root, button } = card( page );

			expect( ( await root.boundingBox() )!.width ).toBeLessThanOrEqual(
				320
			);
			const box = ( await button.boundingBox() )!;
			expect( box.width ).toBe( 64 );
			expect( box.height ).toBe( 64 );
		} );
	}

	test( 'keeps the horizontal card with a 64px image and button and no 320px cap', async ( {
		page,
	} ) => {
		await page.setViewportSize( { width: 1280, height: 900 } );
		await openBlockPage( page, 'player-block-horizontal' );
		const { root, button } = card( page );

		const sizes = await root.evaluate( ( element ) => {
			const box = ( part: string ) =>
				element
					.querySelector( `.wp-block-radplapag-player__${ part }` )!
					.getBoundingClientRect();
			const image = element
				.querySelector( 'img' )!
				.getBoundingClientRect();
			return {
				card: element.getBoundingClientRect().width,
				image: { width: image.width, height: image.height },
				imageRight: box( 'image' ).right,
				infoLeft: box( 'info' ).left,
				infoTop: box( 'info' ).top,
				imageBottom: box( 'image' ).bottom,
			};
		} );
		expect( sizes.card ).toBeGreaterThan( 320 );
		expect( sizes.image ).toEqual( { width: 64, height: 64 } );
		expect( sizes.infoLeft ).toBeGreaterThan( sizes.imageRight );
		expect( sizes.infoTop ).toBeLessThan( sizes.imageBottom );
		const box = ( await button.boundingBox() )!;
		expect( box.width ).toBe( 64 );
		expect( box.height ).toBe( 64 );
	} );

	for ( const slug of [
		'player-block-mp3',
		'player-block-vertical',
		'player-block-horizontal',
	] as const ) {
		test( `separates the On Air chip from the radio show by about 0.5rem: ${ slug }`, async ( {
			page,
		} ) => {
			await shiftDate( page, '2026-11-30T04:00:00Z' );
			await openBlockPage( page, slug );
			const line = card( page ).root.locator(
				'.wp-block-radplapag-player__on-air'
			);
			await expect( line.locator( 'strong' ) ).toHaveText(
				'E2E Program A'
			);

			const gap = await line.evaluate( ( element ) => {
				const chip = element
					.querySelector( '.wp-block-radplapag-player__chip' )!
					.getBoundingClientRect();
				const name = element
					.querySelector( 'strong' )!
					.getBoundingClientRect();
				return name.left - chip.right;
			} );
			expect( gap ).toBeGreaterThanOrEqual( 7 );
			expect( gap ).toBeLessThanOrEqual( 10 );
		} );
	}
} );

// ADR 0114: the card takes the background and the text of the theme, and is a
// box (padding and radius) only with a chosen background. The Play icon is black
// or white by the accent, and the button has no border.
test.describe( 'player block: theme colors', () => {
	/**
	 * The colors and the box of a card, and the text color around it.
	 *
	 * @param root The card.
	 */
	function layoutOf( root: Locator ) {
		return root.evaluate( ( element ) => {
			const style = getComputedStyle( element );
			return {
				color: style.color,
				parentColor: getComputedStyle( element.parentElement! ).color,
				background: style.backgroundColor,
				padding: style.paddingTop,
				radius: style.borderTopLeftRadius,
			};
		} );
	}

	for ( const slug of [
		'player-block-mp3',
		'player-block-horizontal',
	] as const ) {
		test( `has no background, padding or radius of its own and the text of the theme: ${ slug }`, async ( {
			page,
		} ) => {
			await openBlockPage( page, slug );
			const layout = await layoutOf( card( page ).root );
			expect( layout.background ).toBe( 'rgba(0, 0, 0, 0)' );
			expect( layout.color ).toBe( layout.parentColor );
			expect( layout.padding ).toBe( '0px' );
			expect( layout.radius ).toBe( '0px' );
		} );
	}

	test( 'is a box only with a chosen background', async ( { page } ) => {
		await openBlockPage( page, 'player-block-colors' );

		const textOnly = await layoutOf( card( page, 0 ).root );
		expect( textOnly.color ).toBe( 'rgb(26, 26, 26)' );
		expect( textOnly.background ).toBe( 'rgba(0, 0, 0, 0)' );
		expect( textOnly.padding ).toBe( '0px' );
		expect( textOnly.radius ).toBe( '0px' );

		const backgroundOnly = await layoutOf( card( page, 1 ).root );
		expect( backgroundOnly.background ).toBe( 'rgb(240, 240, 240)' );
		expect( backgroundOnly.color ).toBe( backgroundOnly.parentColor );
		expect( backgroundOnly.padding ).toBe( '16px' );
		expect( backgroundOnly.radius ).toBe( '8px' );

		const dark = await layoutOf( card( page, 2 ).root );
		expect( dark.background ).toBe( 'rgb(18, 18, 18)' );
		expect( dark.color ).toBe( 'rgb(255, 255, 255)' );
		expect( dark.padding ).toBe( '16px' );
		expect( dark.radius ).toBe( '8px' );
	} );

	test( 'paints the icon, the pause bars and the spinner black or white by the accent', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'player-block-colors' );

		// The states come from the classes of the button, set here without playing.
		const icons = ( index: number ) =>
			card( page, index ).button.evaluate( ( button ) => {
				const icon = button.querySelector(
					'.wp-block-radplapag-player__icon'
				)!;
				const play = getComputedStyle( icon ).backgroundColor;
				button.classList.add( 'is-playing' );
				const pause = getComputedStyle( icon ).backgroundColor;
				button.classList.replace( 'is-playing', 'is-connecting' );
				const spinner = getComputedStyle(
					button,
					'::after'
				).borderTopColor;
				button.classList.remove( 'is-connecting' );
				return { play, pause, spinner };
			} );

		const black = 'rgb(0, 0, 0)';
		const white = 'rgb(255, 255, 255)';
		expect( await icons( 0 ) ).toEqual( {
			play: black,
			pause: black,
			spinner: black,
		} );
		expect( await icons( 3 ) ).toEqual( {
			play: white,
			pause: white,
			spinner: white,
		} );
	} );

	test( 'paints an accent with alpha and takes the white icon for it', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'blocks-color-formats' );
		const { button } = card( page );

		// #000000bf, a theme palette color that only six-digit hex lost (ADR 0119).
		await expect( button ).toHaveCSS(
			'background-color',
			'rgba(0, 0, 0, 0.75)'
		);
		await expect(
			button.locator( '.wp-block-radplapag-player__icon' )
		).toHaveCSS( 'background-color', 'rgb(255, 255, 255)' );
	} );

	for ( const [ slug, indexes ] of [
		[ 'player-block-mp3', [ 0 ] ],
		[ 'player-block-colors', [ 0, 2 ] ],
	] as const ) {
		test( `keeps the 64px button without a border, with and without colors: ${ slug }`, async ( {
			page,
		} ) => {
			await openBlockPage( page, slug );
			for ( const index of indexes ) {
				const { button } = card( page, index );
				await expect( button ).toHaveCSS( 'border-top-width', '0px' );
				const box = ( await button.boundingBox() )!;
				expect( box.width ).toBe( 64 );
				expect( box.height ).toBe( 64 );
			}
		} );
	}
} );

// A7 of spec 0043: the font size, colors and padding of the block panel go to
// the card, and the lines in em follow the chosen size. The editor preview has
// its own test in blocks.spec.ts.
test.describe( 'player block: panel options', () => {
	test( 'applies the font size, colors and padding of the block panel', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'player-block-options' );
		const { root } = card( page );

		await expect( root ).toHaveCSS( 'color', 'rgb(26, 26, 26)' );
		// The texts and the link take it too; the chip keeps its red.
		for ( const part of [ 'name', 'on-air', 'link' ] ) {
			await expect(
				root.locator( `.wp-block-radplapag-player__${ part }` )
			).toHaveCSS( 'color', 'rgb(26, 26, 26)' );
		}
		await expect( root ).toHaveCSS(
			'background-color',
			'rgb(240, 240, 240)'
		);
		for ( const side of [ 'top', 'right', 'bottom', 'left' ] ) {
			await expect( root ).toHaveCSS( `padding-${ side }`, '40px' );
		}
		// The theme may make the 24px fluid (clamp), smaller in a narrow canvas;
		// the line of the radio show stays 0.75em of the card.
		const sizes = await root.evaluate( ( element ) => ( {
			card: parseFloat( getComputedStyle( element ).fontSize ),
			onAir: parseFloat(
				getComputedStyle(
					element.querySelector(
						'.wp-block-radplapag-player__on-air'
					)!
				).fontSize
			),
		} ) );
		expect( sizes.card ).toBeGreaterThan( 20 );
		expect( sizes.card ).toBeLessThanOrEqual( 24 );
		expect( sizes.onAir ).toBeCloseTo( sizes.card * 0.75, 1 );
	} );
} );

// ADR 0113: the chip takes the On Air color of the block panel; without one, the red.
test.describe( 'player block: On Air color', () => {
	test( 'paints the text, border and dot of the chip with the chosen color', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'blocks-on-air-color' );
		const chip = card( page ).root.locator(
			'.wp-block-radplapag-player__chip'
		);
		await expect( chip ).toBeVisible();
		await expect( chip ).toHaveCSS( 'color', 'rgb(0, 229, 255)' );
		await expect( chip ).toHaveCSS(
			'border-top-color',
			'rgb(0, 229, 255)'
		);
		expect(
			await chip.evaluate(
				( element ) =>
					getComputedStyle( element, '::before' ).backgroundColor
			)
		).toBe( 'rgb(0, 229, 255)' );
	} );

	test( 'keeps the red without a chosen color', async ( { page } ) => {
		await openBlockPage( page, 'player-block-options' );
		const chip = card( page ).root.locator(
			'.wp-block-radplapag-player__chip'
		);
		await expect( chip ).toHaveCSS( 'color', 'rgb(244, 67, 54)' );
		await expect( chip ).toHaveCSS(
			'border-top-color',
			'rgb(244, 67, 54)'
		);
	} );
} );

// ADR 0107: with the link to the player page, the image links there too, as a
// shortcut for the pointer.
test.describe( 'player block: image link', () => {
	test( 'darkens the image on hover, shows the icon and opens the player page in a new tab', async ( {
		page,
		context,
	} ) => {
		await openBlockPage( page, 'player-block-mp3' );
		const { root } = card( page );
		const image = root.locator( '.wp-block-radplapag-player__image-link' );
		const overlay = image.locator(
			'.wp-block-radplapag-player__image-icon'
		);
		const href = await root
			.locator( '.wp-block-radplapag-player__link' )
			.getAttribute( 'href' );
		await expect( image ).toHaveAttribute( 'href', href! );
		await expect( image ).toHaveAttribute( 'target', '_blank' );

		const iconOpacity = () =>
			overlay.evaluate(
				( element ) => getComputedStyle( element, '::after' ).opacity
			);
		await expect( overlay ).toHaveCSS(
			'background-color',
			'rgba(0, 0, 0, 0)'
		);
		expect( await iconOpacity() ).toBe( '0' );
		await image.hover();
		await expect( overlay ).toHaveCSS(
			'background-color',
			'rgba(0, 0, 0, 0.5)'
		);
		await expect.poll( iconOpacity ).toBe( '1' );

		const [ tab ] = await Promise.all( [
			context.waitForEvent( 'page' ),
			image.click(),
		] );
		expect( tab.url() ).toBe( href );
		await tab.close();
		// The click focuses the link: the outline of a theme for :focus (Twenty
		// Twenty-Four) does not show around the image.
		await expect( image ).toBeFocused();
		await expect( image ).toHaveCSS( 'outline-style', 'none' );
	} );

	test( 'keeps the image link out of the tab order and of the accessibility tree', async ( {
		page,
	} ) => {
		await openBlockPage( page, 'player-block-mp3' );
		const { root } = card( page );
		const image = root.locator( '.wp-block-radplapag-player__image-link' );

		await expect( image ).toHaveAttribute( 'tabindex', '-1' );
		await expect( image ).toHaveAttribute( 'aria-hidden', 'true' );
		// The named icon after the button is the only link to the player page.
		await expect( root.getByRole( 'link' ) ).toHaveCount( 1 );
		await expect( root.getByRole( 'link' ) ).toHaveAccessibleName(
			'Open player page (opens in a new tab)'
		);
	} );

	// WebKit does not tab to links by default, as Safari.
	test( 'tabs from the button to the named link without stopping on the image', async ( {
		page,
		browserName,
	} ) => {
		test.skip( browserName === 'webkit', 'WebKit does not tab to links' );
		await openBlockPage( page, 'player-block-mp3' );
		const { root, button } = card( page );
		const link = root.locator( '.wp-block-radplapag-player__link' );

		await button.focus();
		await page.keyboard.press( 'Tab' );
		await expect( link ).toBeFocused();
		await page.keyboard.press( 'Shift+Tab' );
		await expect( button ).toBeFocused();
		await page.keyboard.press( 'Shift+Tab' );
		await expect(
			root.locator( '.wp-block-radplapag-player__image-link' )
		).not.toBeFocused();
	} );
} );
