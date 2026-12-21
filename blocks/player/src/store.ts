// The store of the radplapag/player cards (ADR 0096). Each card gets its own
// controller and <audio> on its first Play; their snapshot goes to the context of the
// card, which the directives of render.php read. One card plays at a time on a page,
// and the Media Session follows the card that played last. The radio show on air of
// each card is recalculated every minute in the browser, so a cached page stays right;
// it never touches playback.
import type { PlayerController } from './controller';
import type { MinuteTicker } from 'src/core/clock/minute-ticker';
import {
	applyMediaSession,
	type MediaSessionDeps,
} from 'src/core/media-session/media-session';
import { getNowPlaying } from 'src/core/schedule/now-playing';
import type { ProgramDefinition, Schedule } from 'src/types/global';

/** The namespace of the store, the one of data-wp-interactive in render.php */
export const NAMESPACE = 'radplapag/player';

/** The texts of the front, translated by render.php in the state of the store */
export interface Texts {
	play: string;
	pause: string;
	connecting: string;
	error: string;
}

/**
 * The context of a card: what render.php prints and what the store writes back from
 * the snapshot of its controller
 */
export interface CardContext {
	streamUrl: string;
	name: string;
	logoUrl: string | null;
	/** The slots of public programs, as RADPLAPAG_SCHEDULE (an empty list without any) */
	schedule: Schedule;
	/** The programs of those slots */
	programs: ProgramDefinition[];
	/** The IANA zone of the site, or null with a manual offset (ADR 0046) */
	timezone: string | null;
	/** The offset of the site from UTC when the page was served, in hours */
	timezoneOffset: number;
	/** The name of the radio show on air, or '' without one */
	onAirName: string;
	/** Whether the slot on air is a rerun */
	onAirRerun: boolean;
	status: 'stopped' | 'connecting' | 'playing';
	error: boolean;
}

/** What the store needs from `@wordpress/interactivity` and the browser, injected for the tests */
export interface StoreDeps {
	/** The context of the card of the directive, or undefined outside a hydrated one */
	getContext: () => CardContext | undefined;
	/** The texts of the state */
	getTexts: () => Texts;
	/** The minute ticker that recalculates the radio show on air of every card */
	ticker: MinuteTicker;
	/** Creates the <audio> of a card */
	createAudio: () => HTMLAudioElement;
	/** Creates the controller of a card */
	createController: (
		audio: HTMLAudioElement,
		streamUrl: string
	) => PlayerController;
	/** navigator.mediaSession and MediaMetadata, or null without them */
	mediaSession: MediaSessionDeps | null;
}

/** A card with its controller */
interface Card {
	context: CardContext;
	controller: PlayerController;
}

/**
 * Creates the definition of the radplapag/player store.
 *
 * The module is also loaded in the editor, where the preview is never hydrated;
 * without a hydrated context the actions do nothing (ADR 0096).
 *
 * @param deps The functions of `@wordpress/interactivity` and the browser it uses.
 * @return The store definition.
 */
export function createPlayerStore( deps: StoreDeps ) {
	const cards = new WeakMap< CardContext, Card >();
	// The card that played last: the others pause when it starts, and the Media
	// Session is its own.
	let active: Card | null = null;
	let clearSession: ( () => void ) | null = null;

	// The cards that show their radio show on air, and the ticker they share.
	const onAirCards = new Set< CardContext >();
	let stopTicker: ( () => void ) | null = null;

	const updateOnAir = ( card: CardContext ) => {
		const onAir = getNowPlaying(
			card.schedule,
			card.programs,
			card.timezoneOffset,
			card.timezone ?? undefined
		).active;
		card.onAirName = onAir?.programName ?? '';
		card.onAirRerun = onAir?.isRerun ?? false;
	};

	const syncSession = ( card: Card ) => {
		if ( deps.mediaSession === null || card !== active ) {
			return;
		}
		clearSession?.();
		clearSession = applyMediaSession( deps.mediaSession, {
			title: card.context.name,
			logoUrl: card.context.logoUrl ?? '',
			onPlay: () => play( card ),
			onPause: () => card.controller.pause(),
			status: card.context.status === 'playing' ? 'playing' : 'paused',
		} );
	};

	const cardOf = ( context: CardContext ): Card => {
		const existing = cards.get( context );
		if ( existing ) {
			return existing;
		}
		const controller = deps.createController(
			deps.createAudio(),
			context.streamUrl
		);
		const card = { context, controller };
		controller.subscribe( () => {
			const { status, error } = controller.getSnapshot();
			context.status = status;
			context.error = error;
			syncSession( card );
		} );
		cards.set( context, card );
		return card;
	};

	const play = ( card: Card ) => {
		if ( active !== null && active !== card ) {
			active.controller.pause();
		}
		active = card;
		void card.controller.play();
	};

	/**
	 * The context of the directive, if it belongs to a hydrated card.
	 *
	 * @return The context, or undefined.
	 */
	const context = () => {
		const current = deps.getContext();
		return current?.streamUrl ? current : undefined;
	};

	return {
		state: {
			/** The accessible name of the button: Pause while it connects or plays */
			get buttonLabel() {
				const texts = deps.getTexts();
				const status = context()?.status ?? 'stopped';
				return status === 'stopped' ? texts.play : texts.pause;
			},
			/** Whether the card connects: aria-busy and the loading indicator */
			get isBusy() {
				return context()?.status === 'connecting';
			},
			/** Whether the card plays: the playing indicator */
			get isPlaying() {
				return context()?.status === 'playing';
			},
			/** The text of the status region of the card */
			get statusText() {
				const texts = deps.getTexts();
				const current = context();
				if ( current?.status === 'connecting' ) {
					return texts.connecting;
				}
				return current?.error ? texts.error : '';
			},
		},
		callbacks: {
			/**
			 * Shows the radio show on air of the card and keeps it right every
			 * minute (data-wp-init).
			 *
			 * @return Stops it, or undefined outside a hydrated card.
			 */
			startOnAir() {
				const current = deps.getContext();
				if ( ! current ) {
					return undefined;
				}
				updateOnAir( current );
				onAirCards.add( current );
				stopTicker ??= deps.ticker.start( () =>
					onAirCards.forEach( updateOnAir )
				);
				return () => {
					onAirCards.delete( current );
					if ( onAirCards.size === 0 && stopTicker !== null ) {
						stopTicker();
						stopTicker = null;
					}
				};
			},
		},
		actions: {
			/** Plays the card, pausing the one that plays, or pauses it */
			toggle() {
				const current = context();
				if ( ! current ) {
					return;
				}
				const card = cardOf( current );
				if ( card.controller.getSnapshot().status === 'stopped' ) {
					play( card );
				} else {
					card.controller.pause();
				}
			},
		},
	};
}
