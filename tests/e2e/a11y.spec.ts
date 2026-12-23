import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from './fixtures';
import { ADMIN_STATE, readSeed, seededId } from './seed';
import { shiftDate, stationInstant } from './support/clock';
import { startPlayback } from './support/player';
import {
	restoreServerTimezone,
	setServerStationTime,
} from './support/server-clock';
import { wpCli } from './support/wp-cli';

/**
 * Scenario 12 (spec 0002 §4.4): axe on the player page, the blocks page and
 * the plugin's meta boxes (their containers only, not core's admin). The
 * criterion is "no new violation", not "zero" (ADR 0023): a violation outside
 * tests/e2e/a11y-baseline.json fails, one that no longer appears is reported
 * as a warning. RADPLAPAG_UPDATE_A11Y_BASELINE=1 rewrites the page's entries.
 */

const BASELINE_FILE = join( __dirname, 'a11y-baseline.json' );
const UPDATE = process.env.RADPLAPAG_UPDATE_A11Y_BASELINE === '1';

/** One baseline entry: what axe says about the violation. */
interface BaselineEntry {
	impact: string | null;
	help: string;
	/** Browsers where axe reports it. */
	browsers: string[];
}

type Baseline = Record< string, BaselineEntry >;

function readBaseline(): Baseline {
	try {
		return JSON.parse( readFileSync( BASELINE_FILE, 'utf8' ) ) as Baseline;
	} catch {
		return {};
	}
}

/**
 * Writes the baseline with its keys sorted, so diffs stay small.
 *
 * @param baseline Baseline.
 */
function writeBaseline( baseline: Baseline ) {
	const sorted: Baseline = {};
	for ( const key of Object.keys( baseline ).sort() ) {
		sorted[ key ] = baseline[ key ];
	}
	writeFileSync( BASELINE_FILE, JSON.stringify( sorted, null, '\t' ) + '\n' );
}

/**
 * axe's selector without what changes from one build or seed to the next:
 * Emotion's hashed classes (`.css-1wcuyrh`), React's `useId()` ids (`#_r_b_`)
 * and the post IDs of the seeded programs (`[data-program-id="18167"]`); and
 * with the classes of each element sorted, as axe writes them in the order of
 * the markup, which changes between WordPress versions.
 * Nodes that only differed by them share one key.
 *
 * @param selector Selector axe reports.
 */
function stableSelector( selector: string ) {
	return selector
		.replace( /\.css-[0-9a-z]+/g, '.css-*' )
		.replace( /#_r_[0-9a-z]+_/g, '#_r_*_' )
		.replace( /\[data-program-id="\d+"\]/g, '[data-program-id="*"]' )
		.replace( /(?:\.[\w*-]+)+/g, ( classes ) =>
			classes
				.split( /(?=\.)/ )
				.sort()
				.join( '' )
		);
}

/**
 * Runs axe and compares its violations with the baseline of `name`. The key
 * is `page · rule · selector`; the entry records the browsers that report it.
 *
 * @param page     Page under test.
 * @param testInfo Running test, for the browser and the warnings.
 * @param name     Stable page name (`player · stopped`).
 * @param include  Selectors of the containers to analyse (default: the page).
 * @param exclude  Selectors left out of them (default: none).
 */
async function expectNoNewViolations(
	page: Page,
	testInfo: TestInfo,
	name: string,
	include: string[] = [],
	exclude: string[] = []
) {
	let builder = new AxeBuilder( { page } );
	for ( const selector of include ) {
		builder = builder.include( selector );
	}
	for ( const selector of exclude ) {
		builder = builder.exclude( selector );
	}
	const { violations } = await builder.analyze();

	const browser = testInfo.project.name;
	const found: Baseline = {};
	for ( const violation of violations ) {
		for ( const node of violation.nodes ) {
			const key = `${ name } · ${ violation.id } · ${ stableSelector(
				node.target.join( ' ' )
			) }`;
			found[ key ] = {
				impact: violation.impact ?? null,
				help: violation.help,
				browsers: [ browser ],
			};
		}
	}

	const baseline = readBaseline();
	const prefix = `${ name } · `;
	// Keeps a rewrite from deleting, and the warnings from listing, the keys
	// of a longer scan name: a rule id has no spaces, so `blocks page · always
	// on air · …` is not a `blocks page` key. A one-word sub-name (`player ·
	// stopped`) would still match, so no scan is named after another's prefix.
	const known = Object.keys( baseline ).filter(
		( key ) =>
			key.startsWith( prefix ) &&
			! key.slice( prefix.length ).split( ' · ' )[ 0 ].includes( ' ' ) &&
			baseline[ key ].browsers.includes( browser )
	);

	if ( UPDATE ) {
		for ( const key of known ) {
			const others = baseline[ key ].browsers.filter(
				( other ) => other !== browser
			);
			if ( others.length ) {
				baseline[ key ].browsers = others;
			} else {
				delete baseline[ key ];
			}
		}
		for ( const [ key, entry ] of Object.entries( found ) ) {
			baseline[ key ] = baseline[ key ]
				? {
						...entry,
						browsers: [
							...baseline[ key ].browsers,
							browser,
						].sort(),
					}
				: entry;
		}
		writeBaseline( baseline );
		return;
	}

	const gone = known.filter( ( key ) => ! ( key in found ) );
	for ( const key of gone ) {
		testInfo.annotations.push( {
			type: 'warning',
			description: `a11y baseline entry no longer found: ${ key }`,
		} );
		// eslint-disable-next-line no-console
		console.warn( `[${ browser }] a11y baseline entry gone: ${ key }` );
	}

	const fresh = Object.keys( found ).filter(
		( key ) => ! known.includes( key )
	);
	expect( fresh, 'violations outside tests/e2e/a11y-baseline.json' ).toEqual(
		[]
	);
}

/**
 * Opens the MP3 station on Monday 06:00, with Program A on air.
 *
 * @param page Player page.
 */
async function openPlayer( page: Page ) {
	await page.clock.install( { time: stationInstant( 'monday', '06:00' ) } );
	await page.goto( readSeed().urls.mp3 );
	await expect( page.getByRole( 'button', { name: 'Play' } ) ).toBeVisible();
}

test.describe( 'a11y: player', () => {
	test( 'stopped', async ( { page }, testInfo ) => {
		await openPlayer( page );

		await expectNoNewViolations( page, testInfo, 'player · stopped' );
	} );

	// Spec 0015 (H7): the h1 hidden from view with the visually hidden pattern.
	test( 'hidden title', async ( { page }, testInfo ) => {
		await page.goto( readSeed().urls[ 'hidden-title' ] );
		await expect(
			page.getByRole( 'button', { name: 'Play' } )
		).toBeVisible();

		await expectNoNewViolations( page, testInfo, 'player · hidden title' );
	} );

	// Spec 0033 (A11, ADR 0085): the link to the site home page in the header.
	test( 'site link', async ( { page }, testInfo ) => {
		await page.goto( readSeed().urls[ 'site-link' ] );
		await expect(
			page.getByRole( 'link', { name: /^Go to / } )
		).toBeVisible();

		await expectNoNewViolations( page, testInfo, 'player · site link' );
	} );

	// Spec 0020 (A12): the line of the current song, below the name.
	test( 'current song', async ( { page }, testInfo ) => {
		await page.goto( readSeed().urls[ 'song-icecast' ] );
		await startPlayback( page );
		await expect(
			page.getByText( 'E2E Artist - First Song' )
		).toBeVisible();

		await expectNoNewViolations( page, testInfo, 'player · current song' );
	} );

	test( 'playing', async ( { page }, testInfo ) => {
		await openPlayer( page );
		await startPlayback( page );

		await expectNoNewViolations( page, testInfo, 'player · playing' );
	} );

	// Gap of the zone 5 audit (4.6): the loading state, with the stream held
	// back so that it lasts.
	test( 'loading', async ( { page }, testInfo ) => {
		let release = () => {};
		const held = new Promise< void >( ( done ) => ( release = done ) );
		await page.route( '**/tone.mp3', async ( route ) => {
			await held;
			await route.continue().catch( () => {} );
		} );
		await openPlayer( page );
		await page.getByRole( 'button', { name: 'Play' } ).click();
		await expect(
			page.getByRole( 'button', { name: 'Pause' } )
		).toHaveAttribute( 'aria-busy', 'true' );
		// The button stays under the mouse (K56), so its tooltip opens, as in
		// `playing`: wait for it so the scenario does not depend on timing.
		await expect( page.getByRole( 'tooltip' ) ).toBeVisible();

		await expectNoNewViolations( page, testInfo, 'player · loading' );

		release();
	} );

	test( 'schedule modal', async ( { page }, testInfo ) => {
		await openPlayer( page );
		await page.getByRole( 'button', { name: 'Weekly Schedule' } ).click();
		await expect( page.getByRole( 'dialog' ) ).toBeVisible();

		await expectNoNewViolations(
			page,
			testInfo,
			'player · schedule modal'
		);
	} );

	test( 'all-programs modal', async ( { page }, testInfo ) => {
		await openPlayer( page );
		await page.getByRole( 'button', { name: 'Radio Shows' } ).click();
		await expect( page.getByRole( 'dialog' ) ).toBeVisible();

		await expectNoNewViolations(
			page,
			testInfo,
			'player · all-programs modal'
		);
	} );

	// Gap of the zone 5 audit (4.6): a program expanded with "Show more", on
	// the station whose programs have extended descriptions and slots.
	test( 'all-programs modal expanded', async ( { page }, testInfo ) => {
		await page.goto( readSeed().urls.always );
		await page.getByRole( 'button', { name: 'Radio Shows' } ).click();
		const dialog = page.getByRole( 'dialog' );
		await expect( dialog ).toBeVisible();
		await dialog
			.getByRole( 'button', { name: 'Show more' } )
			.first()
			.click();
		// axe could measure the program mid-transition: wait for the Collapse of
		// the extended description, not the one of the broadcast times (ADR 0079).
		await expect(
			dialog
				.locator( '.MuiCollapse-entered' )
				.filter( { hasText: 'Program A extended description.' } )
		).toHaveCount( 1 );

		await expectNoNewViolations(
			page,
			testInfo,
			'player · all-programs modal expanded'
		);
	} );

	// axe does not judge whether an `alt` is meaningful or translated.
	test( 'gives the station logo a translated alt and leaves the decorative images empty (C15)', async ( {
		page,
	} ) => {
		await openPlayer( page );

		const alts = await page
			.locator( 'img' )
			.evaluateAll( ( images ) =>
				images.map( ( image ) => image.getAttribute( 'alt' ) )
			);
		expect( alts.sort() ).toEqual(
			[ '', '', `${ await page.title() } logo` ].sort()
		);
	} );
} );

// The blocks read the time on the server: each state sets it (ADR 0121).
test.describe( 'a11y: blocks page with nothing on air', () => {
	// Thursday has no slots, and none starts within 10 minutes.
	test.beforeAll( () => setServerStationTime( 'thursday', '12:00' ) );
	test.afterAll( restoreServerTimezone );

	test( 'the seeded page', async ( { page }, testInfo ) => {
		await page.goto( readSeed().urls.blocks );
		await expect(
			page.locator( '.wp-block-radplapag-schedule' )
		).toBeVisible();
		await expect(
			page.locator( '.wp-block-radplapag-now-playing' )
		).toHaveCount( 0 );

		await expectNoNewViolations(
			page,
			testInfo,
			'blocks page · nothing on air',
			[
				'.wp-block-radplapag-schedule',
				'.wp-block-radplapag-programs-list',
			]
		);
	} );
} );

test.describe( 'a11y: blocks page with Program A on air', () => {
	// Half an hour into the Monday 06:00-10:00 slot.
	test.beforeAll( () => setServerStationTime( 'monday', '06:30' ) );
	test.afterAll( restoreServerTimezone );

	test( 'the seeded page', async ( { page }, testInfo ) => {
		await page.goto( readSeed().urls.blocks );
		await expect(
			page.locator( '.wp-block-radplapag-now-playing article' )
		).toHaveCount( 1 );

		await expectNoNewViolations( page, testInfo, 'blocks page · A on air', [
			'.wp-block-radplapag-now-playing',
			'.wp-block-radplapag-schedule',
			'.wp-block-radplapag-programs-list',
		] );
	} );
} );

test.describe( 'a11y: player block', () => {
	const BLOCK = '.wp-block-radplapag-player';

	// A Thursday at noon, with nothing on air at any seeded station: the red
	// chip on the light background of the theme (AX7) only shows in the rerun
	// scenario, which sets its own time (ADR 0114).
	const NOTHING_ON_AIR = '2026-12-03T12:00:00Z';

	test( 'stopped, with two blocks', async ( { page }, testInfo ) => {
		await shiftDate( page, NOTHING_ON_AIR );
		await page.goto( readSeed().urls[ 'player-block-two' ] );
		await expect( page.locator( BLOCK ) ).toHaveCount( 2 );

		await expectNoNewViolations( page, testInfo, 'player block · stopped', [
			BLOCK,
		] );
	} );

	// The block styles only move the parts of the card (ADR 0099 and 0102): the
	// vertical one, by default, and the horizontal one.
	test( 'stopped, in the vertical style', async ( { page }, testInfo ) => {
		await shiftDate( page, NOTHING_ON_AIR );
		await page.goto( readSeed().urls[ 'player-block-vertical' ] );
		await expect( page.locator( BLOCK ) ).toHaveClass(
			/is-style-vertical/
		);

		await expectNoNewViolations(
			page,
			testInfo,
			'player block · vertical',
			[ BLOCK ]
		);
	} );

	test( 'stopped, in the horizontal style', async ( { page }, testInfo ) => {
		await shiftDate( page, NOTHING_ON_AIR );
		await page.goto( readSeed().urls[ 'player-block-horizontal' ] );
		await expect( page.locator( BLOCK ) ).toHaveClass(
			/is-style-horizontal/
		);

		await expectNoNewViolations(
			page,
			testInfo,
			'player block · horizontal',
			[ BLOCK ]
		);
	} );

	test( 'playing', async ( { page }, testInfo ) => {
		await shiftDate( page, NOTHING_ON_AIR );
		await page.goto( readSeed().urls[ 'player-block-mp3' ] );
		const button = page.locator( `${ BLOCK }__button` );
		await button.click();
		await expect( button ).toHaveClass( /is-playing/ );

		await expectNoNewViolations( page, testInfo, 'player block · playing', [
			BLOCK,
		] );
	} );

	// Monday 10:30 at the station: E2E Program B, a rerun, is on air.
	test( 'with a rerun on air', async ( { page }, testInfo ) => {
		await shiftDate( page, '2026-11-30T05:00:00Z' );
		await page.goto( readSeed().urls[ 'player-block-mp3' ] );
		const onAir = page.locator( `${ BLOCK }__on-air` );
		await expect( onAir ).toHaveText( 'ON AIR E2E Program B (Rerun)', {
			useInnerText: true,
		} );
		// The radio show changes in silence: the line is not a live region.
		await expect( onAir ).not.toHaveAttribute( 'aria-live' );
		await expect( onAir.locator( '[aria-live], [role]' ) ).toHaveCount( 0 );

		await expectNoNewViolations(
			page,
			testInfo,
			'player block · rerun on air',
			[ BLOCK ]
		);
	} );

	test( 'error', async ( { page }, testInfo ) => {
		await shiftDate( page, NOTHING_ON_AIR );
		await page.goto( readSeed().urls[ 'player-block-broken-mp3' ] );
		await page.locator( `${ BLOCK }__button` ).click();
		await expect(
			page.locator( BLOCK ).getByRole( 'status' )
		).not.toHaveText( '' );

		await expectNoNewViolations( page, testInfo, 'player block · error', [
			BLOCK,
		] );
	} );
} );

// Gap of ADR 0023 (audit 4.5): a station with a 24-hour slot on each day, so
// now-playing and the `is-live` branches of the other two always render.
test( 'a11y: blocks page with a program always on air', async ( {
	page,
}, testInfo ) => {
	await page.goto( readSeed().urls[ 'blocks-always-on' ] );
	await expect(
		page.locator( '.wp-block-radplapag-now-playing article' )
	).toHaveCount( 1 );
	await expect(
		page.locator( '.wp-block-radplapag-schedule li.is-live' )
	).not.toHaveCount( 0 );
	await expect(
		page.locator( '.wp-block-radplapag-programs-list li.is-live' )
	).not.toHaveCount( 0 );

	await expectNoNewViolations(
		page,
		testInfo,
		'blocks page · always on air',
		[
			'.wp-block-radplapag-now-playing',
			'.wp-block-radplapag-schedule',
			'.wp-block-radplapag-programs-list',
		]
	);
} );

// The chip of schedule and programs-list with a color chosen in the panel that
// passes on the light background of the theme (ADR 0113): unlike the red of
// «always on air», this scenario has no entries in the baseline.
test( 'a11y: blocks with an On Air color that passes', async ( {
	page,
}, testInfo ) => {
	await page.goto( readSeed().urls[ 'blocks-on-air-color-themed' ] );
	await expect(
		page.locator( '.wp-block-radplapag-schedule__chip' )
	).not.toHaveCount( 0 );
	await expect(
		page.locator( '.wp-block-radplapag-programs-list__chip' )
	).not.toHaveCount( 0 );

	await expectNoNewViolations( page, testInfo, 'blocks page · On Air color', [
		'.wp-block-radplapag-schedule',
		'.wp-block-radplapag-programs-list',
	] );
} );

// The now-playing card (ADR 0110) in its two block styles, with «Up Next»: the
// rotation station always has both. Only the cards with the default colors, the
// ones of the theme (ADR 0114): the red chip on its light background is AX7.
test( 'a11y: now-playing cards with Up Next', async ( { page }, testInfo ) => {
	await page.goto( readSeed().urls[ 'now-playing-layout' ] );
	await expect(
		page.locator( '.wp-block-radplapag-now-playing__upcoming' )
	).not.toHaveCount( 0 );
	await expect(
		page.locator( '.wp-block-radplapag-now-playing.is-style-horizontal' )
	).toHaveCount( 1 );

	await expectNoNewViolations( page, testInfo, 'now-playing cards', [
		'.wp-block-radplapag-now-playing:not(.has-text-color):not(.has-background)',
	] );
} );

/**
 * Opens the edit screen of the MP3 station.
 *
 * @param page Admin page.
 */
async function openStation( page: Page ) {
	await page.goto(
		`/wp-admin/post.php?post=${ seededId( 'station-mp3' ) }&action=edit`
	);
	await expect( page.locator( '#radplapag_station_schedule' ) ).toBeVisible();
}

// Spec 0046 (ADR 0115): the What's New page, with core's markup.
test.describe( "a11y: What's New", () => {
	test.use( { storageState: ADMIN_STATE } );

	test( 'page', async ( { page }, testInfo ) => {
		await page.goto( '/wp-admin/admin.php?page=radplapag-whats-new' );
		await expect( page.locator( '.wrap h1' ) ).toBeVisible();

		await expectNoNewViolations( page, testInfo, "what's new", [
			'#wpbody-content .wrap',
		] );
	} );
} );

test.describe( 'a11y: meta boxes', () => {
	test.use( { storageState: ADMIN_STATE } );

	test( 'station', async ( { page }, testInfo ) => {
		await page.goto(
			`/wp-admin/post.php?post=${ seededId( 'station-mp3' ) }&action=edit`
		);
		await expect(
			page.locator( '#radplapag_station_schedule' )
		).toBeVisible();

		await expectNoNewViolations( page, testInfo, 'station meta boxes', [
			'#radplapag_station_details',
			'#radplapag_station_schedule',
			'#radplapag_station_seo',
		] );
	} );

	// Spec 0037 (ADR 0100): the welcome audio preview is a core MediaElement
	// player. Its markup is core's, out of the plugin's hands, so axe leaves it
	// out (aria-allowed-role on its volume slider; user, 2026-11-30).
	test( 'station with Welcome Audio', async ( { page }, testInfo ) => {
		await page.goto(
			`/wp-admin/post.php?post=${ seededId( 'station-intro' ) }&action=edit`
		);
		await expect(
			page.locator( '.radplapag-station-audio-preview .mejs-container' )
		).toHaveCount( 1 );

		await expectNoNewViolations(
			page,
			testInfo,
			'station meta boxes · welcome audio',
			[ '#radplapag_station_details' ],
			[ '.radplapag-station-audio-preview .mejs-container' ]
		);
	} );

	// axe does not check focus visibility (WCAG 2.4.7).
	test( 'shows the Remove link of a slot when it has the keyboard focus (K20)', async ( {
		page,
	} ) => {
		await page.goto(
			`/wp-admin/post.php?post=${ seededId( 'station-mp3' ) }&action=edit`
		);
		const remove = page
			.locator( '#radplapag_station_schedule .radplapag-remove-program' )
			.first();

		await remove.focus();

		await expect( remove ).toBeFocused();
		const cell = page
			.locator(
				'#radplapag_station_schedule .radplapag-schedule-remove-cell'
			)
			.first();
		await expect( cell ).toHaveCSS( 'opacity', '1' );
		await expect( cell ).toHaveCSS( 'pointer-events', 'auto' );
	} );

	// ADR 0023 gap: rows added by JS. The day has no slots, so the row is new.
	test( 'station with an added slot', async ( { page }, testInfo ) => {
		await openStation( page );
		const thursday = page.locator(
			'.radplapag-schedule-day[data-day="thursday"]'
		);
		await thursday.getByRole( 'button', { name: 'Add Time Slot' } ).click();
		await expect(
			thursday.locator( '.radplapag-program-row' )
		).toHaveCount( 1 );
		// The pointer stays on the new row after the click, and its :hover fades
		// the "Remove" link in: axe could measure it mid-fade (WebKit). The
		// scenario is the row at rest; hover is out of axe's reach (AX5).
		await page.mouse.move( 0, 0 );
		await expect(
			thursday.locator( '.radplapag-schedule-remove-cell' )
		).toHaveCSS( 'opacity', '0' );

		await expectNoNewViolations(
			page,
			testInfo,
			'station meta boxes · added slot',
			[ '#radplapag_station_details', '#radplapag_station_schedule' ]
		);
	} );

	// Spec 0018 (A10): the help open and a "Test Stream" verdict with its list
	// of mounts. The server reaches the media server with the e2e header on
	// admin-ajax.php only (spike R5).
	test( 'station with a stream test result', async ( { page }, testInfo ) => {
		await page.route( '**/wp-admin/admin-ajax.php', ( route ) =>
			route.fallback( {
				headers: {
					...route.request().headers(),
					'x-radplapag-e2e-media': '1',
				},
			} )
		);
		await openStation( page );
		await page.getByText( 'Which URL do I use?' ).click();
		await page
			.locator( '#radplapag_station_stream_url' )
			.fill( 'http://localhost:8901/icecast/' );
		await page.getByRole( 'button', { name: 'Test Stream' } ).click();
		await expect(
			page.locator( '#radplapag_stream_test_result li' )
		).toHaveCount( 1, { timeout: 15_000 } );

		await expectNoNewViolations(
			page,
			testInfo,
			'station meta boxes · stream test',
			[ '#radplapag_station_details' ]
		);
	} );

	// ADR 0023 gap: validation errors on view. The slot error shows when the
	// focus leaves its row; the submit then reports the empty stream URL and
	// is blocked before the schedule is validated again.
	test( 'station with validation errors', async ( { page }, testInfo ) => {
		await openStation( page );
		const monday = page.locator(
			'.radplapag-schedule-day[data-day="monday"]'
		);
		await monday.getByRole( 'button', { name: 'Add Time Slot' } ).click();
		const row = monday.locator( '.radplapag-program-row' ).last();
		await row
			.locator( '.radplapag-program-id' )
			.selectOption( { index: 1 } );
		await row.locator( '.radplapag-program-start' ).fill( '07:00' );
		await row.locator( '.radplapag-program-end' ).fill( '08:00' );
		await page.locator( '#radplapag_station_stream_url' ).focus();
		// Leaving the row sorts the day: the new row moves to the top, and the
		// overlapped one reports the overlap as well.
		await expect(
			monday.locator( '.radplapag-program-error-message.show' ).first()
		).toBeVisible();
		await page.locator( '#radplapag_station_stream_url' ).fill( '' );
		await page.locator( '#publish' ).click();
		await expect(
			page.locator(
				'[data-field="stream_url"] .radplapag-field-error-message'
			)
		).toHaveText( 'This field is required.' );
		// The scroll to the first error can leave a schedule row under the
		// pointer, and its :hover fades the "Remove" link in: axe could measure
		// it mid-fade (WebKit). The scenario is the screen at rest (AX5).
		await page.mouse.move( 0, 0 );
		await page.waitForFunction(
			() => document.getAnimations().length === 0
		);

		await expectNoNewViolations(
			page,
			testInfo,
			'station meta boxes · validation errors',
			[ '#radplapag_station_details', '#radplapag_station_schedule' ]
		);
	} );

	// axe does not analyse :hover (WCAG 1.4.3).
	test( 'uses the darker red for the Remove link of a slot on hover over a row with an error (AX5)', async ( {
		page,
	} ) => {
		await openStation( page );
		const monday = page.locator(
			'.radplapag-schedule-day[data-day="monday"]'
		);
		await monday.getByRole( 'button', { name: 'Add Time Slot' } ).click();
		const row = monday.locator( '.radplapag-program-row' ).last();
		await row
			.locator( '.radplapag-program-id' )
			.selectOption( { index: 1 } );
		await row.locator( '.radplapag-program-start' ).fill( '07:00' );
		await row.locator( '.radplapag-program-end' ).fill( '08:00' );
		await page.locator( '#radplapag_station_stream_url' ).focus();
		const errorRow = monday
			.locator( '.radplapag-program-row.radplapag-error' )
			.first();
		await expect(
			errorRow.locator( '.radplapag-program-error-message.show' )
		).toBeVisible();
		const remove = errorRow.locator( '.radplapag-remove-program' );

		await remove.hover();

		await expect( remove ).toHaveCSS( 'color', 'rgb(179, 45, 46)' );
	} );

	// axe does not follow the keyboard focus (WCAG 2.4.3).
	test( 'keeps the keyboard focus when tabbing into the next slot of the day (K39)', async ( {
		page,
	} ) => {
		await openStation( page );
		const rows = page.locator(
			'.radplapag-schedule-day[data-day="monday"] .radplapag-program-row'
		);
		const next = rows.nth( 1 ).locator( '.radplapag-program-id' );
		await rows.nth( 0 ).locator( '.radplapag-remove-program' ).focus();

		await page.keyboard.press( 'Tab' );
		await expect( next ).toBeFocused();

		// Leaving the first row re-sorts the day 10 ms later with appendChild;
		// wait past that timer before checking the focus again.
		await page.evaluate(
			() => new Promise( ( resolve ) => setTimeout( resolve, 100 ) )
		);
		await expect( next ).toBeFocused();
	} );

	test( 'moves the focus to the next slot when a slot is removed (K39)', async ( {
		page,
	} ) => {
		await openStation( page );
		const rows = page.locator(
			'.radplapag-schedule-day[data-day="monday"] .radplapag-program-row'
		);
		const nextIndex = await rows
			.nth( 1 )
			.getAttribute( 'data-program-index' );
		await rows.nth( 0 ).locator( '.radplapag-remove-program' ).focus();

		await page.keyboard.press( 'Enter' );

		await expect( rows ).toHaveCount( 2 );
		await expect(
			page.locator(
				`.radplapag-schedule-day[data-day="monday"] .radplapag-program-row[data-program-index="${ nextIndex }"] .radplapag-program-id`
			)
		).toBeFocused();
	} );

	// axe does not follow the keyboard focus (WCAG 3.3.1, 2.4.3).
	test( 'moves the focus to the first slot with an error on submit (K45)', async ( {
		page,
	} ) => {
		await openStation( page );
		const monday = page.locator(
			'.radplapag-schedule-day[data-day="monday"]'
		);
		await monday.getByRole( 'button', { name: 'Add Time Slot' } ).click();
		const row = monday.locator( '.radplapag-program-row' ).last();
		await row
			.locator( '.radplapag-program-id' )
			.selectOption( { index: 1 } );
		await row.locator( '.radplapag-program-start' ).fill( '07:00' );
		await row.locator( '.radplapag-program-end' ).fill( '08:00' );

		await page.locator( '#publish' ).click();

		const focused = page.locator( '.radplapag-program-id:focus' );
		await expect( focused ).toHaveCount( 1 );
		await expect( focused ).toHaveAttribute( 'aria-invalid', 'true' );
		const errorId = await focused.getAttribute( 'aria-describedby' );
		await expect( page.locator( `[id="${ errorId }"]` ) ).toBeVisible();
	} );

	test( 'program', async ( { page }, testInfo ) => {
		await page.goto(
			`/wp-admin/post.php?post=${ seededId( 'program-A' ) }&action=edit`
		);
		await expect(
			page.locator( '#radplapag_program_details' )
		).toBeVisible();

		await expectNoNewViolations( page, testInfo, 'program meta box', [
			'#radplapag_program_details',
		] );
	} );
} );

// The survey notice (spec 0030 A14, ADR 0080). The seed hides it; these tests
// move the start mark 49 hours back and put it back. They skip themselves once
// the window is over (January 31, 2027, site time): the release after 3.7.0 removes the survey.
test.describe( 'a11y: survey', () => {
	test.use( { storageState: ADMIN_STATE } );
	test.skip(
		new Date() >= new Date( '2027-01-31T00:00:00+05:30' ),
		'The survey window is over.'
	);

	test.beforeAll( () => {
		wpCli(
			'option',
			'update',
			'radplapag_survey_since',
			String( Math.floor( Date.now() / 1000 ) - 49 * 3600 )
		);
	} );

	test.afterAll( () => {
		wpCli(
			'option',
			'update',
			'radplapag_survey_since',
			String( Math.floor( Date.now() / 1000 ) )
		);
	} );

	test( 'notice on the Dashboard', async ( { page }, testInfo ) => {
		await page.goto( '/wp-admin/' );
		await expect(
			page.locator( '.radplapag-survey-notice' )
		).toBeVisible();

		await expectNoNewViolations( page, testInfo, 'survey notice', [
			'.radplapag-survey-notice',
		] );
	} );
} );
