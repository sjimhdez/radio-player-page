// The controller of the live stream of one card. Its own, not a copy of the
// player's audio-controller.ts, which carries Web Audio, the volume and the welcome
// audio (ADR 0097): it loads the stream with the source of its protocol, reloads it
// on every Play, reconnects it as the player does (ADR 0061) and publishes an
// immutable snapshot with subscribe()/getSnapshot().
import { isIOSDevice, type Platform } from 'src/core/audio/platform';
import { detectProtocol } from 'src/core/audio/protocol';
import { createDashSource } from 'src/core/audio/sources/dash';
import { createDirectSource } from 'src/core/audio/sources/direct';
import { createHlsSource } from 'src/core/audio/sources/hls';
import type {
	AudioSource,
	DashMediaPlayer,
	HlsClass,
} from 'src/core/audio/sources/types';
import {
	defaultClock,
	type Clock,
	type TimerHandle,
} from 'src/core/clock/minute-ticker';

/**
 * How long the live stream may play without advancing before it counts as cut, and
 * how long an attempt to reconnect may take to play, in ms; the player's (ADR 0061)
 */
export const STALL_MS = 8000;

/**
 * How often the progress of the live stream is read, in ms: often enough to notice a
 * stall well within STALL_MS
 */
const WATCH_INTERVAL_MS = 1000;

/** The waits before each attempt to reconnect, in ms: six, ~1 min; the player's (ADR 0061) */
export const RECONNECT_DELAYS_MS: readonly number[] = [
	1000, 2000, 4000, 8000, 15000, 30000,
];

/** What a card shows: stopped, connecting (loading or waiting for data) or playing */
export type CardStatus = 'stopped' | 'connecting' | 'playing';

/** The state of a card; error stays after a pause until the next Play */
export interface ControllerSnapshot {
	status: CardStatus;
	error: boolean;
}

/** Loaders of the streaming libraries; the dynamic imports of the sources by default */
export interface StreamingLoaders {
	loadHls?: () => Promise< HlsClass >;
	loadDash?: () => Promise< DashMediaPlayer >;
}

/** The controller of a card */
export interface PlayerController {
	/** Adds a listener called on every change of the snapshot; returns its unsubscribe */
	subscribe: ( listener: () => void ) => () => void;
	/** The current state; the same reference until something changes */
	getSnapshot: () => ControllerSnapshot;
	/** Loads the live stream and plays it; does nothing while it plays */
	play: () => Promise< void >;
	/** Pauses, cancelling a load in progress */
	pause: () => void;
	/** Releases the source and stops listening to the element */
	dispose: () => void;
}

/** The events of the element the controller listens to */
const AUDIO_EVENTS = [ 'playing', 'pause', 'waiting', 'error', 'ended' ];

/**
 * Whether a play() rejection comes from a pause or a new load (K81)
 *
 * @param error What play() rejected with.
 */
const isAbort = ( error: unknown ) =>
	error instanceof DOMException && error.name === 'AbortError';

/**
 * Creates the controller of the live stream of a card.
 *
 * @param options           The options.
 * @param options.audio     The element of the card, created by the view script.
 * @param options.streamUrl The URL of the live stream.
 * @param options.loaders   Loaders of hls.js and dashjs (their import() by default).
 * @param options.platform  The user agent and touch points, for native HLS on iOS (ADR 0036).
 * @param options.clock     The time source and timers of the reconnection (the globals by default).
 * @return The controller, stopped.
 */
export function createPlayerController( {
	audio,
	streamUrl,
	loaders = {},
	platform = { userAgent: '', maxTouchPoints: 0 },
	clock = defaultClock,
}: {
	audio: HTMLAudioElement;
	streamUrl: string;
	loaders?: StreamingLoaders;
	platform?: Platform;
	clock?: Clock;
} ): PlayerController {
	const isIOS = isIOSDevice( platform.userAgent, platform.maxTouchPoints );
	const listeners = new Set< () => void >();
	let snapshot: ControllerSnapshot = { status: 'stopped', error: false };
	let source: AudioSource | null = null;
	// The pending play(), returned to the calls made before it settles (K80).
	let pendingPlay: Promise< void > | null = null;
	// Bumped by pause() and dispose(): what an earlier load reports afterwards is
	// ignored (ADR 0034).
	let generation = 0;
	// Whether the start() of the source is pending: its outcome decides, so the error
	// and the pause of the retry without crossOrigin are not published (K83).
	let starting = false;
	// Whether the loaded stream has played: from then on a cut reconnects (ADR 0061).
	let armed = false;
	// Whether a reconnection is in progress, its attempts and the timer of the next
	// one, or of the end of the current one.
	let reconnecting = false;
	let attempts = 0;
	let reconnectTimer: TimerHandle | null = null;
	// The watch of the progress of the stream: the time of the element and when it was
	// last seen moving.
	let watchTimer: TimerHandle | null = null;
	let lastTime = 0;
	let lastProgressAt = 0;

	const update = ( next: Partial< ControllerSnapshot > ) => {
		const merged = { ...snapshot, ...next };
		if (
			merged.status === snapshot.status &&
			merged.error === snapshot.error
		) {
			return;
		}
		snapshot = merged;
		listeners.forEach( ( listener ) => listener() );
	};

	// The retry without crossOrigin is always allowed: the card has no Web Audio.
	const createSource = (): AudioSource => {
		switch ( detectProtocol( streamUrl ) ) {
			case 'hls':
				return createHlsSource( {
					loadHls: loaders.loadHls,
					isIOS,
					retryWithoutCors: true,
				} );
			case 'dash':
				return createDashSource( { loadDash: loaders.loadDash } );
			case 'direct':
				return createDirectSource( { retryWithoutCors: true } );
		}
	};

	const release = () => {
		source?.destroy();
		source = null;
	};

	const stopWatching = () => {
		if ( watchTimer !== null ) {
			clock.clearInterval( watchTimer );
		}
		watchTimer = null;
	};

	const stopReconnecting = () => {
		reconnecting = false;
		attempts = 0;
		if ( reconnectTimer !== null ) {
			clock.clearTimeout( reconnectTimer );
		}
		reconnectTimer = null;
	};

	/** Cancels whatever is in progress: what it reports afterwards is ignored */
	const cancel = () => {
		generation += 1;
		starting = false;
		pendingPlay = null;
		armed = false;
		stopWatching();
		stopReconnecting();
	};

	/** The load failed, or the stream failed before it played: stops with the error */
	const fail = () => {
		cancel();
		release();
		audio.pause();
		update( { status: 'stopped', error: true } );
	};

	/**
	 * Loads the live stream with a new source. Rejects if its play() rejects; what the
	 * source reports later goes to sourceFailed() while this load is the current one.
	 */
	const startSource = async () => {
		const current = generation;
		const failed = () => {
			if ( generation === current ) {
				sourceFailed();
			}
		};
		release();
		source = createSource();
		starting = true;
		try {
			await source.start( audio, streamUrl, {
				onError: failed,
				onPlayRejected: failed,
			} );
		} finally {
			if ( generation === current ) {
				starting = false;
			}
		}
	};

	/** A load of Play: stops with the error if it fails, quietly if it was aborted */
	const load = async () => {
		const current = generation;
		update( { status: 'connecting', error: false } );
		try {
			await startSource();
		} catch ( error ) {
			if ( generation !== current ) {
				return;
			}
			if ( isAbort( error ) ) {
				release();
				update( { status: 'stopped' } );
				return;
			}
			fail();
		}
	};

	/** Ends the attempt in progress as failed, and waits for the next or gives up */
	const failAttempt = () => {
		generation += 1;
		starting = false;
		if ( reconnectTimer !== null ) {
			clock.clearTimeout( reconnectTimer );
		}
		reconnectTimer = null;
		if ( attempts < RECONNECT_DELAYS_MS.length ) {
			scheduleAttempt();
			return;
		}
		fail();
	};

	/**
	 * One attempt to reconnect: a load of the live stream, as Play does (ADR 0032). It
	 * fails if its play() rejects or if it does not play within STALL_MS.
	 */
	const attemptReconnect = async () => {
		attempts += 1;
		const current = generation;
		reconnectTimer = clock.setTimeout( () => {
			reconnectTimer = null;
			release();
			failAttempt();
		}, STALL_MS );
		try {
			await startSource();
		} catch {
			if ( generation === current ) {
				failAttempt();
			}
		}
	};

	const scheduleAttempt = () => {
		reconnectTimer = clock.setTimeout(
			() => void attemptReconnect(),
			RECONNECT_DELAYS_MS[ attempts ]
		);
	};

	/** The stream that was playing was cut: shows the loading and reconnects */
	const startReconnect = () => {
		stopWatching();
		// What the cut source reports from now on is ignored.
		generation += 1;
		armed = false;
		reconnecting = true;
		attempts = 0;
		update( { status: 'connecting', error: false } );
		scheduleAttempt();
	};

	/**
	 * A fatal error of hls.js or dashjs, or a play() they started that was rejected:
	 * during an attempt it fails; once the stream has played it is a cut; before, it
	 * is the error of the load.
	 */
	const sourceFailed = () => {
		if ( reconnecting ) {
			failAttempt();
		} else if ( armed ) {
			startReconnect();
		} else {
			fail();
		}
	};

	/**
	 * Reads the progress of the stream once: if it has played, should play, comes from
	 * a source without Media Source and its time has not moved for STALL_MS, it was
	 * cut. Chromium waits (the card shows connecting) and WebKit stalls, both without
	 * an error (ADR 0061).
	 */
	const watch = () => {
		const now = clock.now();
		const shouldAdvance =
			armed &&
			! audio.paused &&
			source !== null &&
			! source.usesMediaSource();
		if ( ! shouldAdvance || audio.currentTime !== lastTime ) {
			lastTime = audio.currentTime;
			lastProgressAt = now;
			return;
		}
		if ( now - lastProgressAt >= STALL_MS ) {
			startReconnect();
		}
	};

	const startWatching = () => {
		if ( watchTimer !== null ) {
			return;
		}
		lastTime = audio.currentTime;
		lastProgressAt = clock.now();
		watchTimer = clock.setInterval( watch, WATCH_INTERVAL_MS );
	};

	const onAudioEvent = ( event: Event ) => {
		if ( event.type === 'playing' ) {
			// playing comes from the element: hls.js plays on MANIFEST_PARSED and
			// dashjs on its own (ADR 0034). It also ends a reconnection.
			if ( snapshot.status === 'stopped' ) {
				return;
			}
			stopReconnecting();
			armed = true;
			startWatching();
			update( { status: 'playing', error: false } );
			return;
		}
		// While it reconnects, the cut element has nothing to publish.
		if ( reconnecting || starting || snapshot.status === 'stopped' ) {
			return;
		}
		switch ( event.type ) {
			case 'waiting':
				if ( snapshot.status === 'playing' ) {
					update( { status: 'connecting' } );
				}
				return;
			case 'pause':
				// The pause before the end of a cut stream is not one from outside.
				if ( audio.ended ) {
					return;
				}
				// A pause from outside (a call, the system, the lock screen): what the
				// paused element reports afterwards is not a cut (ADR 0061).
				cancel();
				update( { status: 'stopped' } );
				return;
			default:
				// error or ended: a cut once it has played, the error of the load before.
				if ( armed ) {
					startReconnect();
				} else {
					fail();
				}
		}
	};

	AUDIO_EVENTS.forEach( ( type ) =>
		audio.addEventListener( type, onAudioEvent )
	);

	return {
		subscribe( listener ) {
			listeners.add( listener );
			return () => {
				listeners.delete( listener );
			};
		},
		getSnapshot: () => snapshot,
		play() {
			if ( pendingPlay ) {
				return pendingPlay;
			}
			// The same live stream is playing: nothing to do. Otherwise load it, so it
			// plays from the live edge instead of the buffer (ADR 0032).
			if ( snapshot.status === 'playing' && ! audio.paused ) {
				return Promise.resolve();
			}
			// A load of the user cancels a reconnection.
			cancel();
			const attempt: Promise< void > = load().finally( () => {
				if ( pendingPlay === attempt ) {
					pendingPlay = null;
				}
			} );
			pendingPlay = attempt;
			return attempt;
		},
		pause() {
			cancel();
			// A load in progress is cancelled: hls.js would play on MANIFEST_PARSED and
			// dashjs on its own.
			release();
			audio.pause();
			update( { status: 'stopped' } );
		},
		dispose() {
			cancel();
			release();
			AUDIO_EVENTS.forEach( ( type ) =>
				audio.removeEventListener( type, onAudioEvent )
			);
		},
	};
}
