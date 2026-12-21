// The controller of a card: loads the live stream with the source of its protocol,
// with the retry without crossOrigin always allowed (no Web Audio), reloads it on
// every Play (ADR 0032) and publishes three statuses and an error flag.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	createPlayerController,
	RECONNECT_DELAYS_MS,
	STALL_MS,
} from './controller';
import { installFakeAudio, media } from 'src/test/fake-audio';
import { createFakeClock } from 'src/test/fake-clock';
import { createFakeDash, createFakeHls } from 'src/test/fake-streaming';

const MP3 = 'https://radio.test/live.mp3';
const HLS = 'https://radio.test/live.m3u8';
const DASH = 'https://radio.test/live.mpd';

let restore: () => void;
beforeEach( () => {
	restore = installFakeAudio();
} );
afterEach( () => restore() );

/**
 * A controller for url on a new element, with fakes of hls.js and dashjs.
 *
 * @param url               The stream URL.
 * @param options           Overrides of the platform.
 * @param options.userAgent The user agent.
 */
function setup( url: string, { userAgent = 'Mozilla/5.0 (X11; Linux)' } = {} ) {
	const audio = new Audio();
	const hls = createFakeHls();
	const dash = createFakeDash();
	const time = createFakeClock( 0 );
	const controller = createPlayerController( {
		audio,
		streamUrl: url,
		loaders: { loadHls: hls.loadHls, loadDash: dash.loadDash },
		platform: { userAgent, maxTouchPoints: 0 },
		clock: time.clock,
	} );
	return { audio, hls, dash, time, controller };
}

/** Lets the pending promises of the sources settle */
const flush = () => new Promise( ( resolve ) => setTimeout( resolve ) );

describe( 'createPlayerController', () => {
	it( 'starts stopped, without an error', () => {
		const { controller } = setup( MP3 );

		expect( controller.getSnapshot() ).toEqual( {
			status: 'stopped',
			error: false,
		} );
	} );

	it( 'plays an MP3 through audio.src with crossOrigin anonymous', async () => {
		const { audio, controller } = setup( MP3 );

		await controller.play();

		expect( audio.src ).toBe( MP3 );
		expect( audio.crossOrigin ).toBe( 'anonymous' );
		expect( controller.getSnapshot().status ).toBe( 'playing' );
	} );

	it( 'is connecting while play() is pending', () => {
		media.hold = true;
		const { controller } = setup( MP3 );

		void controller.play();

		expect( controller.getSnapshot().status ).toBe( 'connecting' );
	} );

	it( 'loads HLS with hls.js and stays connecting until the element plays', async () => {
		const { audio, hls, controller } = setup( HLS );

		await controller.play();

		expect( hls.loadHls ).toHaveBeenCalledOnce();
		expect( hls.instances[ 0 ].loadSource ).toHaveBeenCalledWith( HLS );
		expect( audio.crossOrigin ).toBeNull();
		expect( controller.getSnapshot().status ).toBe( 'connecting' );

		audio.dispatchEvent( new Event( 'playing' ) );
		expect( controller.getSnapshot().status ).toBe( 'playing' );
	} );

	it( 'plays HLS natively on iOS, without hls.js', async () => {
		const { audio, hls, controller } = setup( HLS, {
			userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
		} );

		await controller.play();

		expect( hls.loadHls ).not.toHaveBeenCalled();
		expect( audio.src ).toBe( HLS );
		expect( audio.crossOrigin ).toBe( 'anonymous' );
	} );

	it( 'loads DASH with dashjs', async () => {
		const { dash, controller } = setup( DASH );

		await controller.play();

		expect( dash.loadDash ).toHaveBeenCalledOnce();
		expect( dash.players[ 0 ].initialize ).toHaveBeenCalledWith(
			expect.any( HTMLAudioElement ),
			DASH,
			true
		);
	} );

	it( 'retries once without crossOrigin when the stream has no CORS', async () => {
		media.corsBlocked.add( MP3 );
		const { audio, controller } = setup( MP3 );

		await controller.play();

		expect( media.play ).toHaveBeenCalledTimes( 2 );
		expect( audio.crossOrigin ).toBeNull();
		expect( controller.getSnapshot() ).toEqual( {
			status: 'playing',
			error: false,
		} );
	} );

	it( 'stops with an error when the stream fails', async () => {
		media.failing.add( MP3 );
		const { controller } = setup( MP3 );

		await controller.play();

		expect( controller.getSnapshot() ).toEqual( {
			status: 'stopped',
			error: true,
		} );
	} );

	it( 'ignores an error of the element while the load is pending: its outcome decides (K83)', async () => {
		media.hold = true;
		const { audio, controller } = setup( MP3 );

		const playing = controller.play();
		audio.dispatchEvent( new Event( 'error' ) );
		audio.dispatchEvent( new Event( 'pause' ) );
		expect( controller.getSnapshot() ).toEqual( {
			status: 'connecting',
			error: false,
		} );

		media.release();
		await playing;
		expect( controller.getSnapshot() ).toEqual( {
			status: 'playing',
			error: false,
		} );
	} );

	it( 'stops with an error on a fatal error of hls.js before it plays', async () => {
		const { hls, controller } = setup( HLS );
		await controller.play();

		hls.instances[ 0 ].handlers.hlsError( 'hlsError', { fatal: true } );

		expect( controller.getSnapshot() ).toEqual( {
			status: 'stopped',
			error: true,
		} );
		expect( hls.instances[ 0 ].destroy ).toHaveBeenCalled();
	} );

	it( 'reports a rejected play() of hls.js after MANIFEST_PARSED', async () => {
		media.failing.add( '' );
		const { hls, controller } = setup( HLS );
		await controller.play();

		hls.instances[ 0 ].handlers.hlsManifestParsed( 'hlsManifestParsed', {
			fatal: false,
		} );
		await vi.waitFor( () =>
			expect( controller.getSnapshot().error ).toBe( true )
		);
		expect( controller.getSnapshot().status ).toBe( 'stopped' );
	} );

	it( 'keeps the error after a pause, and Play clears it', async () => {
		media.failing.add( MP3 );
		const { controller } = setup( MP3 );
		await controller.play();

		controller.pause();
		expect( controller.getSnapshot() ).toEqual( {
			status: 'stopped',
			error: true,
		} );

		media.failing.clear();
		await controller.play();
		expect( controller.getSnapshot() ).toEqual( {
			status: 'playing',
			error: false,
		} );
	} );

	it( 'does nothing on Play while it plays', async () => {
		const { controller } = setup( MP3 );
		await controller.play();

		await controller.play();

		expect( media.load ).toHaveBeenCalledOnce();
	} );

	it( 'reloads the live stream on Play after a pause (ADR 0032)', async () => {
		const { controller } = setup( MP3 );
		await controller.play();

		controller.pause();
		expect( media.pause ).toHaveBeenCalledOnce();
		expect( controller.getSnapshot().status ).toBe( 'stopped' );

		await controller.play();
		expect( media.load ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'returns the pending play() to a second Play (K80)', () => {
		media.hold = true;
		const { controller } = setup( MP3 );

		const first = controller.play();

		expect( controller.play() ).toBe( first );
		expect( media.load ).toHaveBeenCalledOnce();
	} );

	it( 'cancels a pending load on pause: what it reports later is ignored (ADR 0034)', async () => {
		media.hold = true;
		const { controller } = setup( MP3 );
		const playing = controller.play();

		controller.pause();
		media.fail( 'AbortError' );
		await playing;

		expect( controller.getSnapshot() ).toEqual( {
			status: 'stopped',
			error: false,
		} );
	} );

	it( 'cancels a pending hls.js load on pause', async () => {
		const { hls, controller } = setup( HLS );
		await controller.play();

		controller.pause();

		expect( hls.instances[ 0 ].destroy ).toHaveBeenCalled();
		expect( controller.getSnapshot().status ).toBe( 'stopped' );
	} );

	it( 'stays stopped without an error when the system pauses the load (K81)', async () => {
		media.hold = true;
		const { audio, controller } = setup( MP3 );
		const playing = controller.play();

		audio.pause();
		media.fail( 'AbortError' );
		await playing;

		expect( controller.getSnapshot() ).toEqual( {
			status: 'stopped',
			error: false,
		} );
	} );

	it( 'stops on a pause from outside while it plays', async () => {
		const { audio, controller } = setup( MP3 );
		await controller.play();

		audio.pause();

		expect( controller.getSnapshot() ).toEqual( {
			status: 'stopped',
			error: false,
		} );
	} );

	it( 'is connecting while the element waits for data, and playing again after', async () => {
		const { audio, controller } = setup( MP3 );
		await controller.play();

		audio.dispatchEvent( new Event( 'waiting' ) );
		expect( controller.getSnapshot().status ).toBe( 'connecting' );

		audio.dispatchEvent( new Event( 'playing' ) );
		expect( controller.getSnapshot().status ).toBe( 'playing' );
	} );

	it( 'ignores a playing of the element while it is stopped', () => {
		const { audio, controller } = setup( MP3 );

		audio.dispatchEvent( new Event( 'playing' ) );

		expect( controller.getSnapshot().status ).toBe( 'stopped' );
	} );

	it( 'notifies its listeners on a change, with a new snapshot, until they unsubscribe', async () => {
		const { controller } = setup( MP3 );
		const listener = vi.fn();
		const before = controller.getSnapshot();
		const unsubscribe = controller.subscribe( listener );

		await controller.play();
		expect( listener ).toHaveBeenCalled();
		expect( controller.getSnapshot() ).not.toBe( before );

		listener.mockClear();
		unsubscribe();
		controller.pause();
		expect( listener ).not.toHaveBeenCalled();
	} );

	it( 'keeps the same snapshot when nothing changes', async () => {
		const { audio, controller } = setup( MP3 );
		await controller.play();
		const snapshot = controller.getSnapshot();

		audio.dispatchEvent( new Event( 'playing' ) );

		expect( controller.getSnapshot() ).toBe( snapshot );
	} );

	it( 'stops listening to the element and releases its source on dispose', async () => {
		const { audio, hls, controller } = setup( HLS );
		await controller.play();

		controller.dispose();
		audio.dispatchEvent( new Event( 'playing' ) );

		expect( hls.instances[ 0 ].destroy ).toHaveBeenCalled();
		expect( controller.getSnapshot().status ).toBe( 'connecting' );
	} );
} );

describe( 'reconnection of the live stream (ADR 0061)', () => {
	it( 'waits 1, 2, 4, 8, 15 and 30 s, and an attempt may take 8 s, as the player', () => {
		expect( RECONNECT_DELAYS_MS ).toEqual( [
			1000, 2000, 4000, 8000, 15000, 30000,
		] );
		expect( STALL_MS ).toBe( 8000 );
	} );

	it.each( [ 'error', 'ended' ] )(
		'reconnects after an %s of the element while it plays, without publishing an error',
		async ( type ) => {
			const { audio, time, controller } = setup( MP3 );
			await controller.play();

			audio.dispatchEvent( new Event( type ) );
			expect( controller.getSnapshot() ).toEqual( {
				status: 'connecting',
				error: false,
			} );

			time.advance( 999 );
			expect( media.load ).toHaveBeenCalledOnce();
			time.advance( 1 );
			await flush();
			expect( media.load ).toHaveBeenCalledTimes( 2 );
			expect( controller.getSnapshot() ).toEqual( {
				status: 'playing',
				error: false,
			} );
		}
	);

	it( 'reconnects when the time of the element stops moving for 8 s', async () => {
		const { time, controller } = setup( MP3 );
		await controller.play();

		time.advance( STALL_MS - 1000 );
		expect( controller.getSnapshot().status ).toBe( 'playing' );
		time.advance( 1000 );
		expect( controller.getSnapshot().status ).toBe( 'connecting' );
	} );

	it( 'reconnects when the element waits for data and its time stops for 8 s, as Chromium after a cut', async () => {
		const { audio, time, controller } = setup( MP3 );
		await controller.play();

		audio.dispatchEvent( new Event( 'waiting' ) );
		time.advance( STALL_MS );
		time.advance( 1000 );
		await flush();

		expect( media.load ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'does not reconnect while the time of the element moves', async () => {
		const { audio, time, controller } = setup( MP3 );
		await controller.play();

		for ( let second = 1; second <= 20; second++ ) {
			audio.currentTime = second;
			time.advance( 1000 );
		}

		expect( controller.getSnapshot().status ).toBe( 'playing' );
	} );

	it( 'does not watch the time of a Media Source stream', async () => {
		const { audio, time, controller } = setup( HLS );
		await controller.play();
		audio.dispatchEvent( new Event( 'playing' ) );

		time.advance( 60000 );

		expect( controller.getSnapshot().status ).toBe( 'playing' );
	} );

	it( 'reconnects after a fatal error of hls.js once it has played', async () => {
		const { audio, hls, time, controller } = setup( HLS );
		await controller.play();
		audio.dispatchEvent( new Event( 'playing' ) );

		hls.instances[ 0 ].handlers.hlsError( 'hlsError', { fatal: true } );
		expect( controller.getSnapshot() ).toEqual( {
			status: 'connecting',
			error: false,
		} );

		time.advance( 1000 );
		await flush();
		expect( hls.instances ).toHaveLength( 2 );
	} );

	it( 'tries six times and then stops with the error', async () => {
		const { audio, time, controller } = setup( MP3 );
		await controller.play();
		media.failing.add( MP3 );
		audio.dispatchEvent( new Event( 'error' ) );

		for ( const delay of RECONNECT_DELAYS_MS ) {
			const loads = media.load.mock.calls.length;
			time.advance( delay - 1 );
			expect( media.load.mock.calls.length ).toBe( loads );
			time.advance( 1 );
			await flush();
			// Two loads per attempt: the retry without crossOrigin.
			expect( media.load.mock.calls.length ).toBe( loads + 2 );
		}

		expect( controller.getSnapshot() ).toEqual( {
			status: 'stopped',
			error: true,
		} );
		time.advance( 60000 );
		await flush();
		expect( media.load ).toHaveBeenCalledTimes( 13 );
	} );

	it( 'fails an attempt that does not play within 8 s and waits for the next', async () => {
		const { audio, time, controller } = setup( MP3 );
		await controller.play();
		audio.dispatchEvent( new Event( 'error' ) );
		media.hold = true;

		time.advance( 1000 );
		expect( media.load ).toHaveBeenCalledTimes( 2 );
		time.advance( STALL_MS );
		expect( controller.getSnapshot().status ).toBe( 'connecting' );
		time.advance( 2000 );
		expect( media.load ).toHaveBeenCalledTimes( 3 );

		// The rejection of the failed attempt (the next load aborts its play()) is
		// ignored: no attempt is added.
		media.fail( 'AbortError' );
		await flush();
		expect( controller.getSnapshot().status ).toBe( 'connecting' );
		time.advance( STALL_MS + 4000 );
		expect( media.load ).toHaveBeenCalledTimes( 4 );
	} );

	it( 'ignores the events of the cut element while it reconnects', async () => {
		const { audio, controller } = setup( MP3 );
		await controller.play();
		audio.dispatchEvent( new Event( 'error' ) );

		audio.dispatchEvent( new Event( 'pause' ) );
		audio.dispatchEvent( new Event( 'error' ) );

		expect( controller.getSnapshot() ).toEqual( {
			status: 'connecting',
			error: false,
		} );
	} );

	it( 'cancels the reconnection on pause', async () => {
		const { audio, time, controller } = setup( MP3 );
		await controller.play();
		audio.dispatchEvent( new Event( 'error' ) );

		controller.pause();
		time.advance( 60000 );

		expect( media.load ).toHaveBeenCalledOnce();
		expect( time.timerCount() ).toBe( 0 );
		expect( controller.getSnapshot() ).toEqual( {
			status: 'stopped',
			error: false,
		} );
	} );

	it( 'loads at once on Play while it reconnects, without the pending attempt', async () => {
		const { audio, time, controller } = setup( MP3 );
		await controller.play();
		audio.dispatchEvent( new Event( 'error' ) );

		await controller.play();
		expect( media.load ).toHaveBeenCalledTimes( 2 );
		time.advance( 1000 );
		expect( media.load ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'cancels the reconnection and the watch on dispose', async () => {
		const { audio, time, controller } = setup( MP3 );
		await controller.play();
		audio.dispatchEvent( new Event( 'error' ) );

		controller.dispose();

		expect( time.timerCount() ).toBe( 0 );
	} );

	it( 'stops watching after a pause from outside: a later cut does not reconnect', async () => {
		const { audio, time, controller } = setup( MP3 );
		await controller.play();

		audio.pause();
		time.advance( 60000 );
		audio.dispatchEvent( new Event( 'error' ) );

		expect( time.timerCount() ).toBe( 0 );
		expect( controller.getSnapshot().status ).toBe( 'stopped' );
	} );
} );
