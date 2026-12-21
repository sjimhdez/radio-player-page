// The store of the cards: a controller and an <audio> per card, created on the first
// Play; the snapshot goes to the context of the card; one card plays at a time; the
// Media Session follows the card that plays.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createPlayerController } from './controller';
import {
	createPlayerStore,
	NAMESPACE,
	type CardContext,
	type Texts,
} from './store';
import {
	createMinuteTicker,
	type MinuteTicker,
} from 'src/core/clock/minute-ticker';
import type { Schedule } from 'src/types/global';
import { installFakeAudio, media } from 'src/test/fake-audio';

const TEXTS: Texts = {
	play: 'Play',
	pause: 'Pause',
	connecting: 'Connecting...',
	error: 'Unable to play the stream. Try again later.',
};

// Part of the grid of docs/known-issues.md that the e2e seeds, in Asia/Kolkata.
const SCHEDULE: Schedule = {
	monday: [
		{ program_id: 'a', start: '06:00', end: '10:00', is_rerun: false },
		{ program_id: 'b', start: '10:00', end: '14:00', is_rerun: true },
	],
	sunday: [
		{ program_id: 'e', start: '23:55', end: '00:30', is_rerun: false },
	],
};

const PROGRAMS = [
	{ id: 'a', name: 'Program A' },
	{ id: 'b', name: 'Program B' },
	{ id: 'e', name: 'Program E' },
];

let restore: () => void;
beforeEach( () => {
	restore = installFakeAudio();
} );
afterEach( () => restore() );

/**
 * The context render.php prints for a card.
 *
 * @param name The station name, also the last part of its stream URL.
 */
const card = ( name: string ): CardContext => ( {
	streamUrl: `https://radio.test/${ name }.mp3`,
	name,
	logoUrl: `https://radio.test/${ name }.png`,
	schedule: SCHEDULE,
	programs: PROGRAMS,
	timezone: 'Asia/Kolkata',
	timezoneOffset: 5.5,
	onAirName: '',
	onAirRerun: false,
	status: 'stopped',
	error: false,
} );

/** A fake navigator.mediaSession with its handlers */
function fakeSession() {
	const handlers: Record< string, ( () => void ) | null > = {};
	const session = {
		metadata: null as MediaMetadata | null,
		playbackState: 'none' as MediaSessionPlaybackState,
		setActionHandler: vi.fn(
			( action: string, handler: ( () => void ) | null ) => {
				handlers[ action ] = handler;
			}
		),
	};
	return { session, handlers };
}

/**
 * A store whose directives run on the card that current points to.
 *
 * @param options              The options.
 * @param options.mediaSession Whether there is a Media Session.
 * @param options.ticker       The minute ticker of the radio show on air.
 */
function setup( {
	mediaSession = true,
	ticker = createMinuteTicker(),
}: { mediaSession?: boolean; ticker?: MinuteTicker } = {} ) {
	const current: { context: CardContext | undefined } = {
		context: undefined,
	};
	const fake = fakeSession();
	const createAudio = vi.fn( () => new Audio() );
	const definition = createPlayerStore( {
		getContext: () => current.context,
		getTexts: () => TEXTS,
		ticker,
		createAudio,
		createController: ( audio, streamUrl ) =>
			createPlayerController( { audio, streamUrl } ),
		mediaSession: mediaSession
			? {
					session: fake.session,
					createMetadata: ( init ) => init as MediaMetadata,
				}
			: null,
	} );

	/**
	 * Runs fn as a directive of the card with context.
	 *
	 * @param context The context of the card.
	 * @param fn      What the directive runs.
	 */
	const on = < T >( context: CardContext, fn: () => T ): T => {
		current.context = context;
		try {
			return fn();
		} finally {
			current.context = undefined;
		}
	};

	return { definition, on, createAudio, ...fake };
}

/** Lets the pending promises of the controller settle */
const flush = () => new Promise( ( resolve ) => setTimeout( resolve ) );

describe( 'player block store', () => {
	it( 'uses the namespace of render.php', () => {
		const render = readFileSync(
			join( import.meta.dirname, '../render.php' ),
			'utf8'
		);

		expect( render ).toContain( `data-wp-interactive="${ NAMESPACE }"` );
	} );

	it( 'does nothing without a hydrated context, as in the editor preview', () => {
		const { definition, createAudio } = setup();

		expect( () => definition.actions.toggle() ).not.toThrow();
		expect( createAudio ).not.toHaveBeenCalled();
	} );

	it( 'does nothing for a station without a stream URL', () => {
		const { definition, on, createAudio } = setup();
		const silent = { ...card( 'silent' ), streamUrl: '' };

		on( silent, () => definition.actions.toggle() );

		expect( createAudio ).not.toHaveBeenCalled();
		expect( silent.status ).toBe( 'stopped' );
		expect( on( silent, () => definition.state.statusText ) ).toBe( '' );
	} );

	it( 'plays the stream of the card on toggle, with one element per card', async () => {
		const { definition, on, createAudio } = setup();
		const live = card( 'live' );

		on( live, () => definition.actions.toggle() );
		await flush();

		expect( live.status ).toBe( 'playing' );
		expect( media.play ).toHaveBeenCalledWith( live.streamUrl );
		on( live, () => definition.actions.toggle() );
		on( live, () => definition.actions.toggle() );
		expect( createAudio ).toHaveBeenCalledOnce();
	} );

	it( 'names the button Play when stopped and Pause while it connects or plays', async () => {
		const { definition, on } = setup();
		const live = card( 'live' );
		const label = () => on( live, () => definition.state.buttonLabel );

		expect( label() ).toBe( 'Play' );
		media.hold = true;
		on( live, () => definition.actions.toggle() );
		expect( label() ).toBe( 'Pause' );
		media.release();
		await flush();
		expect( label() ).toBe( 'Pause' );
	} );

	it( 'is busy and says it is connecting while it connects', () => {
		const { definition, on } = setup();
		const live = card( 'live' );
		media.hold = true;

		on( live, () => definition.actions.toggle() );

		expect( on( live, () => definition.state.isBusy ) ).toBe( true );
		expect( on( live, () => definition.state.statusText ) ).toBe(
			'Connecting...'
		);
	} );

	it( 'says nothing while it plays and is not busy', async () => {
		const { definition, on } = setup();
		const live = card( 'live' );

		on( live, () => definition.actions.toggle() );
		await flush();

		expect( on( live, () => definition.state.isBusy ) ).toBe( false );
		expect( on( live, () => definition.state.statusText ) ).toBe( '' );
		expect( on( live, () => definition.state.isPlaying ) ).toBe( true );
	} );

	it( 'pauses on a second toggle', async () => {
		const { definition, on } = setup();
		const live = card( 'live' );
		on( live, () => definition.actions.toggle() );
		await flush();

		on( live, () => definition.actions.toggle() );

		expect( live.status ).toBe( 'stopped' );
		expect( on( live, () => definition.state.buttonLabel ) ).toBe( 'Play' );
	} );

	it( 'keeps saying the error after a pause', async () => {
		const { definition, on } = setup();
		const broken = card( 'broken' );
		media.failing.add( broken.streamUrl );

		on( broken, () => definition.actions.toggle() );
		await flush();
		expect( on( broken, () => definition.state.statusText ) ).toBe(
			TEXTS.error
		);

		on( broken, () => definition.actions.toggle() );
		await flush();
		expect( broken.error ).toBe( true );
		expect( on( broken, () => definition.state.statusText ) ).toBe(
			TEXTS.error
		);
	} );

	it( 'pauses the card that plays when another one starts', async () => {
		const { definition, on } = setup();
		const first = card( 'first' );
		const second = card( 'second' );
		on( first, () => definition.actions.toggle() );
		await flush();

		on( second, () => definition.actions.toggle() );
		await flush();

		expect( first.status ).toBe( 'stopped' );
		expect( second.status ).toBe( 'playing' );
	} );

	it( 'fills the Media Session with the card that plays and follows its state', async () => {
		const { definition, on, session } = setup();
		const live = card( 'live' );

		on( live, () => definition.actions.toggle() );
		await flush();

		expect( session.metadata ).toMatchObject( {
			title: 'live',
			artwork: expect.arrayContaining( [
				expect.objectContaining( { src: live.logoUrl } ),
			] ),
		} );
		expect( session.playbackState ).toBe( 'playing' );

		on( live, () => definition.actions.toggle() );
		expect( session.playbackState ).toBe( 'paused' );
	} );

	it( 'plays and pauses the card from the Media Session handlers', async () => {
		const { definition, on, handlers } = setup();
		const live = card( 'live' );
		on( live, () => definition.actions.toggle() );
		await flush();

		handlers.pause?.();
		expect( live.status ).toBe( 'stopped' );

		handlers.play?.();
		await flush();
		expect( live.status ).toBe( 'playing' );
	} );

	it( 'moves the Media Session to the card that starts', async () => {
		const { definition, on, session } = setup();
		const first = card( 'first' );
		const second = card( 'second' );
		on( first, () => definition.actions.toggle() );
		await flush();

		on( second, () => definition.actions.toggle() );
		await flush();

		expect( session.metadata ).toMatchObject( { title: 'second' } );
	} );

	it( 'plays without a Media Session', async () => {
		const { definition, on } = setup( { mediaSession: false } );
		const live = card( 'live' );

		on( live, () => definition.actions.toggle() );
		await flush();

		expect( live.status ).toBe( 'playing' );
	} );

	it( 'sends no artwork without a logo', async () => {
		const { definition, on, session } = setup();
		const live = { ...card( 'live' ), logoUrl: null };

		on( live, () => definition.actions.toggle() );
		await flush();

		expect( session.metadata ).toMatchObject( { artwork: [] } );
	} );
} );

// The radio show on air, recalculated in the browser so a cached page stays right
// (ADR 0046, 0096): informative only, it never touches playback.
describe( 'radio show on air of the player block', () => {
	beforeEach( () => {
		vi.useFakeTimers();
	} );
	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'shows the radio show on air when the card hydrates', () => {
		// Monday 09:30 in Asia/Kolkata (+5:30).
		vi.setSystemTime( new Date( '2026-11-30T04:00:00Z' ) );
		const { definition, on } = setup();
		const live = card( 'live' );

		on( live, () => definition.callbacks.startOnAir() );

		expect( live.onAirName ).toBe( 'Program A' );
		expect( live.onAirRerun ).toBe( false );
	} );

	it( 'changes the radio show when the minute changes, without reloading', () => {
		// Monday 09:59:30 in Asia/Kolkata.
		vi.setSystemTime( new Date( '2026-11-30T04:29:30Z' ) );
		const { definition, on } = setup();
		const live = card( 'live' );
		on( live, () => definition.callbacks.startOnAir() );

		vi.advanceTimersByTime( 30_000 );

		expect( live.onAirName ).toBe( 'Program B' );
		expect( live.onAirRerun ).toBe( true );
	} );

	it( 'empties the line when no radio show is on air', () => {
		// Monday 13:59:30 in Asia/Kolkata: Program B ends at 14:00.
		vi.setSystemTime( new Date( '2026-11-30T08:29:30Z' ) );
		const { definition, on } = setup();
		const live = card( 'live' );
		on( live, () => definition.callbacks.startOnAir() );
		expect( live.onAirName ).toBe( 'Program B' );

		vi.advanceTimersByTime( 30_000 );

		expect( live.onAirName ).toBe( '' );
		expect( live.onAirRerun ).toBe( false );
	} );

	it( 'keeps a slot that crosses midnight on air on the next day', () => {
		// Monday 00:10 in Asia/Kolkata: Program E started on Sunday at 23:55.
		vi.setSystemTime( new Date( '2026-11-29T18:40:00Z' ) );
		const { definition, on } = setup();
		const live = card( 'live' );

		on( live, () => definition.callbacks.startOnAir() );

		expect( live.onAirName ).toBe( 'Program E' );
	} );

	it( 'follows the time zone of the station over the offset served with the page', () => {
		// Monday 09:30 in Asia/Kolkata; the offset is stale (ADR 0046).
		vi.setSystemTime( new Date( '2026-11-30T04:00:00Z' ) );
		const { definition, on } = setup();
		const live = { ...card( 'live' ), timezoneOffset: 0 };

		on( live, () => definition.callbacks.startOnAir() );

		expect( live.onAirName ).toBe( 'Program A' );
	} );

	it( 'uses the offset without a time zone', () => {
		vi.setSystemTime( new Date( '2026-11-30T04:00:00Z' ) );
		const { definition, on } = setup();
		const live = { ...card( 'live' ), timezone: null };

		on( live, () => definition.callbacks.startOnAir() );

		expect( live.onAirName ).toBe( 'Program A' );
	} );

	it( 'ignores the slots of a program it does not know (ADR 0045)', () => {
		vi.setSystemTime( new Date( '2026-11-30T04:00:00Z' ) );
		const { definition, on } = setup();
		const live = { ...card( 'live' ), programs: [] };

		on( live, () => definition.callbacks.startOnAir() );

		expect( live.onAirName ).toBe( '' );
	} );

	it( 'shows nothing with an empty schedule, which PHP prints as a list', () => {
		vi.setSystemTime( new Date( '2026-11-30T04:00:00Z' ) );
		const { definition, on } = setup();
		const live = { ...card( 'live' ), schedule: [] as unknown as Schedule };

		on( live, () => definition.callbacks.startOnAir() );

		expect( live.onAirName ).toBe( '' );
	} );

	it( 'recalculates every card with one minute ticker, until the last one stops', () => {
		vi.setSystemTime( new Date( '2026-11-30T04:29:30Z' ) );
		const real = createMinuteTicker();
		const stop = vi.fn();
		const ticker = {
			start: vi.fn( ( onTick: () => void ) => {
				const stopReal = real.start( onTick );
				return () => {
					stop();
					stopReal();
				};
			} ),
		};
		const { definition, on } = setup( { ticker } );
		const first = card( 'first' );
		const second = card( 'second' );

		const stopFirst = on( first, () => definition.callbacks.startOnAir() );
		const stopSecond = on( second, () =>
			definition.callbacks.startOnAir()
		);
		vi.advanceTimersByTime( 30_000 );

		expect( ticker.start ).toHaveBeenCalledTimes( 1 );
		expect( [ first.onAirName, second.onAirName ] ).toEqual( [
			'Program B',
			'Program B',
		] );

		stopFirst?.();
		expect( stop ).not.toHaveBeenCalled();
		stopSecond?.();
		expect( stop ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'never touches playback', () => {
		vi.setSystemTime( new Date( '2026-11-30T04:29:30Z' ) );
		const { definition, on, createAudio } = setup();
		const live = card( 'live' );

		on( live, () => definition.callbacks.startOnAir() );
		vi.advanceTimersByTime( 120_000 );

		expect( createAudio ).not.toHaveBeenCalled();
		expect( live.status ).toBe( 'stopped' );
	} );

	it( 'does nothing without a hydrated context, as in the editor preview', () => {
		const ticker = { start: vi.fn( () => () => {} ) };
		const { definition } = setup( { ticker } );

		expect( definition.callbacks.startOnAir() ).toBeUndefined();
		expect( ticker.start ).not.toHaveBeenCalled();
	} );
} );
