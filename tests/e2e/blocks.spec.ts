import type { FrameLocator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { ADMIN_STATE, readSeed, seededId } from './seed';
import {
	restoreServerTimezone,
	setServerStationTime,
} from './support/server-clock';

/**
 * Scenario 11 (spec 0002 §4.4): the three blocks on the front end and in the
 * editor. The PHP resolves "now" with the server clock, so the front end sets
 * it for each state (ADR 0121); the other pages only check the structure the
 * grid gives (days, programs), never which program is on air.
 */

const BLOCKS = [
	'radplapag/now-playing',
	'radplapag/schedule',
	'radplapag/programs-list',
] as const;

/** Grid programs of tests/e2e/fixtures/seed-e2e.php. */
const LETTERS = [ 'A', 'B', 'C', 'D', 'E', 'G', 'H' ];

/** Days of the grid that have slots, Monday to Sunday. */
const GRID_DAYS = [ 'monday', 'tuesday', 'wednesday', 'saturday', 'sunday' ];

const SCHEDULED_STATION = 'E2E MP3';
const UNSCHEDULED_STATION = 'E2E Live';

/**
 * Checks the seeded page against the grid: the days, the Monday slots (with
 * the chip on Program A when it is on air) and every program in the list.
 *
 * @param page   Page on the seeded blocks page.
 * @param aOnAir Whether Program A is on air.
 */
async function expectSeededGrid( page: Page, aOnAir: boolean ) {
	const schedule = page.locator( '.wp-block-radplapag-schedule' );
	await expect( schedule ).toHaveCount( 1 );
	const days = await schedule
		.locator( 'section[data-day]' )
		.evaluateAll( ( sections ) =>
			sections.map( ( section ) => section.getAttribute( 'data-day' ) )
		);
	expect( [ ...days ].sort() ).toEqual( [ ...GRID_DAYS ].sort() );
	await expect(
		schedule.locator( 'section[data-day="monday"] li' )
	).toHaveText( [
		aOnAir
			? /^06:00-10:00On Air E2E Program A/
			: /^06:00-10:00E2E Program A/,
		/^10:00-14:00E2E Program B \(Rerun\)/,
		/^22:00-02:00E2E Program C/,
	] );

	const programsList = page.locator( '.wp-block-radplapag-programs-list' );
	await expect( programsList ).toHaveCount( 1 );
	const programIds = LETTERS.map( ( letter ) =>
		seededId( `program-${ letter }` )
	);
	const listedIds = await programsList
		.locator( 'article[data-program-id]' )
		.evaluateAll( ( nodes ) =>
			nodes.map( ( node ) => node.getAttribute( 'data-program-id' ) )
		);
	expect( [ ...listedIds ].sort() ).toEqual( [ ...programIds ].sort() );
	for ( const letter of LETTERS ) {
		await expect(
			programsList.locator( '.wp-block-title', {
				hasText: `E2E Program ${ letter }`,
			} )
		).toHaveCount( 1 );
	}
	await expect( page.locator( '.is-empty' ) ).toHaveCount( 0 );
}

test.describe( 'blocks: front end with nothing on air', () => {
	// Thursday has no slots, and none starts within the 10 minutes of Up Next.
	test.beforeAll( () => setServerStationTime( 'thursday', '12:00' ) );
	test.afterAll( restoreServerTimezone );

	test( 'the seeded page renders the three blocks for the station', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls.blocks );

		await expectSeededGrid( page, false );
		// With nothing on air or up next, now-playing prints nothing.
		await expect(
			page.locator( '.wp-block-radplapag-now-playing' )
		).toHaveCount( 0 );
		await expect( page.locator( 'li.is-live' ) ).toHaveCount( 0 );
		await expect( page.locator( '[class$="__chip"]' ) ).toHaveCount( 0 );
	} );
} );

test.describe( 'blocks: front end with Program A on air', () => {
	// Half an hour into the Monday 06:00-10:00 slot, hours before Up Next.
	test.beforeAll( () => setServerStationTime( 'monday', '06:30' ) );
	test.afterAll( restoreServerTimezone );

	test( 'the seeded page marks Program A on air in the three blocks', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls.blocks );

		await expectSeededGrid( page, true );
		const programA = seededId( 'program-A' );
		const live = page.locator(
			'.wp-block-radplapag-schedule section[data-day="monday"] li.is-live'
		);
		await expect( live ).toHaveCount( 1 );
		await expect(
			live.locator( '.wp-block-radplapag-schedule__chip' )
		).toHaveText( 'On Air' );
		await expect(
			page.locator(
				'.wp-block-radplapag-now-playing article[data-program-id]'
			)
		).toHaveAttribute( 'data-program-id', programA );
		await expect(
			page.locator(
				'.wp-block-radplapag-now-playing__chip, .wp-block-radplapag-schedule__chip, .wp-block-radplapag-programs-list__chip'
			)
		).toHaveCount( 3 );
		await expect(
			page.locator(
				`.wp-block-radplapag-programs-list article[data-program-id="${ programA }"] .wp-block-radplapag-programs-list__chip`
			)
		).toHaveCount( 1 );
	} );
} );

/**
 * The editor canvas: an iframe when every block in the post is apiVersion 3
 * and nothing forces the legacy canvas, the page itself otherwise.
 *
 * @param page Editor page.
 */
async function editorCanvas( page: Page ): Promise< Page | FrameLocator > {
	const iframe = page.locator( 'iframe[name="editor-canvas"]' );
	return ( await iframe.count() ) > 0
		? page.frameLocator( 'iframe[name="editor-canvas"]' )
		: page;
}

/** What each block previews for a station that is gone (K47). */
const EMPTY_PREVIEW: Record< ( typeof BLOCKS )[ number ], string > = {
	'radplapag/now-playing': 'On Air: nothing to show',
	'radplapag/schedule': 'No weekly schedule for this station.',
	'radplapag/programs-list': 'No radio shows for this station.',
};

const MISSING_NOTICE =
	'This radio station no longer exists or is not published. Choose another one.';

/**
 * Opens an editor screen without the welcome guide, once the post is loaded.
 *
 * @param page Admin page.
 * @param path Editor URL (`post-new.php` or `post.php?post=…&action=edit`).
 */
async function openEditor( page: Page, path: string ) {
	await page.goto( path );
	await page.waitForFunction(
		() =>
			// @ts-expect-error -- wp is the editor global.
			window.wp?.data?.select( 'core/editor' )?.getCurrentPostId?.() > 0
	);
	await page.evaluate( () => {
		// @ts-expect-error -- wp is the editor global.
		const { dispatch } = window.wp.data;
		dispatch( 'core/preferences' ).set(
			'core/edit-post',
			'welcomeGuide',
			false
		);
	} );
	const guide = page.locator( '.edit-post-welcome-guide' );
	if ( await guide.isVisible() ) {
		await page.keyboard.press( 'Escape' );
	}
	await expect( guide ).toBeHidden();
}

/**
 * Opens a new post in the block editor without the welcome guide and with the
 * block settings sidebar open.
 *
 * @param page Admin page.
 */
function openNewPost( page: Page ) {
	return openEditor( page, '/wp-admin/post-new.php' );
}

/**
 * Inserts the three blocks and returns their client IDs by name.
 *
 * @param page Editor page.
 */
function insertBlocks( page: Page ) {
	return page.evaluate( ( names ) => {
		// @ts-expect-error -- wp is the editor global.
		const { blocks, data } = window.wp;
		const created = names.map( ( name ) => blocks.createBlock( name ) );
		data.dispatch( 'core/block-editor' ).insertBlocks( created );
		return Object.fromEntries(
			created.map( ( block: { name: string; clientId: string } ) => [
				block.name,
				block.clientId,
			] )
		) as Record< string, string >;
	}, BLOCKS );
}

/**
 * Inserts a block with the given attributes and returns its client ID.
 *
 * @param page       Editor page.
 * @param name       Block name.
 * @param attributes Block attributes.
 */
function insertBlock(
	page: Page,
	name: string,
	attributes: Record< string, number | string >
) {
	return page.evaluate(
		( [ blockName, attrs ] ) => {
			// @ts-expect-error -- wp is the editor global.
			const { blocks, data } = window.wp;
			const block = blocks.createBlock( blockName, attrs );
			data.dispatch( 'core/block-editor' ).insertBlocks( [ block ] );
			return block.clientId as string;
		},
		[ name, attributes ] as const
	);
}

/**
 * Station attributes stored in a block.
 *
 * @param page     Editor page.
 * @param clientId Block client ID.
 */
function stationAttributesOf( page: Page, clientId: string ) {
	return page.evaluate( ( id ) => {
		// @ts-expect-error -- wp is the editor global.
		const { stationId, stationIndex } = window.wp.data
			.select( 'core/block-editor' )
			.getBlockAttributes( id );
		return { stationId, stationIndex } as {
			stationId: number;
			stationIndex: number;
		};
	}, clientId );
}

/**
 * Position and ID of a station in the editor data, by its title.
 *
 * @param page    Editor page.
 * @param station Station title.
 */
async function editorStation( page: Page, station: string ) {
	const found = await page.evaluate( ( label ) => {
		const stations =
			// @ts-expect-error -- the editor data of the block.
			window.radplapagScheduleBlock.stations as {
				label: string;
				id: number;
			}[];
		const index = stations.findIndex(
			( candidate ) => candidate.label === label
		);
		return {
			stationId: index < 0 ? 0 : Number( stations[ index ].id ),
			stationIndex: index,
		};
	}, station );
	expect( found.stationIndex, station ).toBeGreaterThanOrEqual( 0 );
	return found;
}

/**
 * Selects a block and shows its settings in the inspector.
 *
 * Right after `selectBlock` the inspector may still show the block selected
 * before (insertBlocks selects the last one), so it waits for the block card.
 *
 * @param page     Editor page.
 * @param clientId Block client ID.
 */
async function inspectBlock( page: Page, clientId: string ) {
	const { name, title } = await page.evaluate( ( id ) => {
		// @ts-expect-error -- wp is the editor global.
		const { blocks, data } = window.wp;
		data.dispatch( 'core/block-editor' ).selectBlock( id );
		( data.dispatch( 'core/editor' ).openGeneralSidebar
			? data.dispatch( 'core/editor' )
			: data.dispatch( 'core/edit-post' )
		).openGeneralSidebar( 'edit-post/block' );
		const blockName = data
			.select( 'core/block-editor' )
			.getBlockName( id ) as string;
		return {
			name: blockName,
			title: blocks.getBlockType( blockName ).title as string,
		};
	}, clientId );
	const inspector = page.locator( '.block-editor-block-inspector' );
	await expect(
		inspector.locator( '.block-editor-block-card__title' )
	).toHaveText( title );
	return {
		name,
		inspector,
		select: inspector.getByRole( 'combobox', {
			name: 'Radio station',
			exact: true,
		} ),
	};
}

/**
 * Selects a block and picks a station in its inspector, then checks the
 * attributes landed on this block: the ID and the index of that moment (D3).
 *
 * @param page     Editor page.
 * @param clientId Block client ID.
 * @param station  Station title, as the select lists it.
 */
async function chooseStation( page: Page, clientId: string, station: string ) {
	const { name, select } = await inspectBlock( page, clientId );
	const expected = await editorStation( page, station );
	const attribute = `attributes[stationId]=${ expected.stationId }&`;
	// ServerSideRender fetches the preview debounced; leaving the block before
	// the request goes out loses it (WP 6.6), so wait for this block's request.
	const preview = page.waitForResponse( ( response ) => {
		const url = decodeURIComponent( response.url() );
		return (
			url.includes( `/block-renderer/${ name }?` ) &&
			url.includes( attribute )
		);
	} );
	await select.selectOption( { label: station } );
	await preview;
	await expect
		.poll( () => stationAttributesOf( page, clientId ) )
		.toEqual( expected );
	await expect( select ).toHaveValue( String( expected.stationId ) );
}

test.describe( 'blocks: editor', () => {
	test.use( { storageState: ADMIN_STATE } );

	test( 'the three blocks are inserted and preview the chosen station', async ( {
		page,
	} ) => {
		await openNewPost( page );
		const ids = await insertBlocks( page );
		for ( const name of BLOCKS ) {
			expect( ids[ name ], name ).toBeTruthy();
		}

		await chooseStation(
			page,
			ids[ 'radplapag/schedule' ],
			SCHEDULED_STATION
		);
		await chooseStation(
			page,
			ids[ 'radplapag/programs-list' ],
			SCHEDULED_STATION
		);
		await chooseStation(
			page,
			ids[ 'radplapag/now-playing' ],
			UNSCHEDULED_STATION
		);

		const canvas = await editorCanvas( page );
		const block = ( name: string ) =>
			canvas.locator( `[data-type="${ name }"]` );

		const schedule = block( 'radplapag/schedule' );
		for ( const day of GRID_DAYS ) {
			await expect(
				schedule.locator( `section[data-day="${ day }"]` )
			).toHaveCount( 1 );
		}
		await expect( schedule.locator( 'section[data-day]' ) ).toHaveCount(
			GRID_DAYS.length
		);

		await expect(
			block( 'radplapag/programs-list' ).locator(
				'article[data-program-id]'
			)
		).toHaveCount( LETTERS.length );

		// In the REST preview a station with nothing on air gets a notice.
		await expect(
			block( 'radplapag/now-playing' ).locator(
				'.wp-block-radplapag-now-playing.is-empty'
			)
		).toContainText( 'On Air: nothing to show' );
	} );

	// K47: a station that is gone (an unknown ID, or no ID and an index past the
	// last station) gets a notice and the empty option, and the preview shows
	// what the front end prints, never another station.
	for ( const name of BLOCKS ) {
		for ( const [ label, attributes, query ] of [
			[
				'an out-of-range station index',
				{ stationIndex: 999 },
				'attributes[stationIndex]=999&',
			],
			[
				'an unknown station ID',
				{ stationId: 999999, stationIndex: 0 },
				'attributes[stationId]=999999&',
			],
		] as const ) {
			test( `${ name } warns and previews the empty block for ${ label } (K47)`, async ( {
				page,
			} ) => {
				await openNewPost( page );
				const preview = page.waitForResponse( ( response ) =>
					decodeURIComponent( response.url() ).includes(
						`/block-renderer/${ name }?`
					)
				);
				const clientId = await insertBlock( page, name, attributes );

				expect(
					decodeURIComponent( ( await preview ).url() )
				).toContain( query );
				const { inspector, select } = await inspectBlock(
					page,
					clientId
				);
				await expect( inspector ).toContainText( MISSING_NOTICE );
				await expect( select ).toHaveValue( '' );
				const canvas = await editorCanvas( page );
				await expect(
					canvas.locator( `[data-type="${ name }"] .is-empty` )
				).toContainText( EMPTY_PREVIEW[ name ] );
				expect( await stationAttributesOf( page, clientId ) ).toEqual( {
					stationId: 0,
					stationIndex: 0,
					...attributes,
				} );
			} );
		}

		test( `${ name }: choosing a station from the notice stores its ID and index (D3)`, async ( {
			page,
		} ) => {
			await openNewPost( page );
			// Choosing before the first preview arrives can lose the next one
			// (ServerSideRender), so wait for it as a user would.
			const first = page.waitForResponse( ( response ) =>
				decodeURIComponent( response.url() ).includes(
					`/block-renderer/${ name }?`
				)
			);
			const clientId = await insertBlock( page, name, {
				stationIndex: 999,
			} );
			await first;
			const { inspector } = await inspectBlock( page, clientId );
			await expect( inspector ).toContainText( MISSING_NOTICE );

			await chooseStation( page, clientId, SCHEDULED_STATION );

			await expect( inspector ).not.toContainText( MISSING_NOTICE );
			await expect( inspector ).not.toContainText( 'by its position' );
			// now-playing depends on the clock: the request with the ID, checked
			// by chooseStation, is what it previews.
			const canvas = await editorCanvas( page );
			const block = canvas.locator( `[data-type="${ name }"]` );
			if ( name === 'radplapag/schedule' ) {
				await expect(
					block.locator( 'section[data-day]' )
				).toHaveCount( GRID_DAYS.length );
			} else if ( name === 'radplapag/programs-list' ) {
				await expect(
					block.locator( 'article[data-program-id]' )
				).toHaveCount( LETTERS.length );
			}
		} );

		test( `${ name }: choosing a heading level stores it and previews it (K53)`, async ( {
			page,
		} ) => {
			await openNewPost( page );
			const station = await editorStation( page, SCHEDULED_STATION );
			// Choosing before the first preview arrives can lose the next one
			// (ServerSideRender), so wait for it as a user would.
			const first = page.waitForResponse( ( response ) =>
				decodeURIComponent( response.url() ).includes(
					`/block-renderer/${ name }?`
				)
			);
			const clientId = await insertBlock( page, name, station );
			await first;
			const { inspector } = await inspectBlock( page, clientId );
			const level = inspector.getByRole( 'combobox', {
				name: 'Heading level',
				exact: true,
			} );
			await expect( level ).toHaveValue( '2' );

			const preview = page.waitForResponse( ( response ) => {
				const url = decodeURIComponent( response.url() );
				return (
					url.includes( `/block-renderer/${ name }?` ) &&
					url.includes( 'attributes[headingLevel]=4' )
				);
			} );
			await level.selectOption( { label: 'H4' } );
			await preview;
			await expect
				.poll( () =>
					page.evaluate(
						( id ) =>
							// @ts-expect-error -- wp is the editor global.
							window.wp.data
								.select( 'core/block-editor' )
								.getBlockAttributes( id )
								.headingLevel as number,
						clientId
					)
				)
				.toBe( 4 );
			await expect( level ).toHaveValue( '4' );
			// now-playing depends on the clock: the request with the level is
			// what it previews.
			if ( name !== 'radplapag/now-playing' ) {
				const canvas = await editorCanvas( page );
				const block = canvas.locator( `[data-type="${ name }"]` );
				await expect( block.locator( 'h4' ).first() ).toBeVisible();
				await expect( block.locator( 'h2' ) ).toHaveCount( 0 );
			}
		} );
	}

	// K54: the titles and descriptions core translates from block.json reach
	// the inserter. The test mu-plugin prefixes them with the header.
	test( 'the inserter shows the translated block titles and descriptions (K54)', async ( {
		page,
	} ) => {
		await page.setExtraHTTPHeaders( { 'X-Radplapag-E2e-Translate': '1' } );
		await openNewPost( page );
		const items = await page.evaluate( ( names ) => {
			// @ts-expect-error -- wp is the editor global.
			const { data } = window.wp;
			return (
				data.select( 'core/block-editor' ).getInserterItems() as {
					name: string;
					title: string;
					description: string;
				}[]
			 )
				.filter( ( item ) => names.includes( item.name ) )
				.map( ( { name, title, description } ) => ( {
					name,
					title,
					description,
				} ) );
		}, BLOCKS );

		expect( items.map( ( item ) => item.name ).sort() ).toEqual(
			[ ...BLOCKS ].sort()
		);
		for ( const item of items ) {
			expect( item.title, item.name ).toMatch( /^\[E2E\] RPP: / );
			expect( item.description, item.name ).toMatch(
				/^\[E2E\] Display /
			);
		}
	} );

	test( 'a block saved without a station ID shows help and stays unchanged (D2)', async ( {
		page,
	} ) => {
		await openEditor(
			page,
			`/wp-admin/post.php?post=${ seededId(
				'page-blocks-legacy'
			) }&action=edit`
		);
		const { clientId, first } = await page.evaluate( () => {
			// @ts-expect-error -- wp is the editor global.
			const { data } = window.wp;
			return {
				clientId: data.select( 'core/block-editor' ).getBlocks()[ 0 ]
					.clientId as string,
				// @ts-expect-error -- the editor data of the block.
				first: window.radplapagScheduleBlock.stations[ 0 ]
					.label as string,
			};
		} );
		const { inspector, select } = await inspectBlock( page, clientId );

		await expect( inspector ).toContainText(
			`Showing “${ first }” because of its position in the list of radio stations. Select it to keep this station if the list changes.`
		);
		await expect( inspector ).not.toContainText( MISSING_NOTICE );
		await expect( select ).toHaveValue( '' );
		expect( await stationAttributesOf( page, clientId ) ).toEqual( {
			stationId: 0,
			stationIndex: 0,
		} );
		expect(
			await page.evaluate(
				() =>
					// @ts-expect-error -- wp is the editor global.
					window.wp.data
						.select( 'core/editor' )
						.isEditedPostDirty() as boolean
			)
		).toBe( false );
	} );
} );

// Spec 0036 (ADR 0096): the player block in the editor. The preview is the
// server render and never plays; the accent sits in the block color panel,
// with Text and Background on WP 6.6 and alone on newer WP.
test.describe( 'blocks: player block in the editor', () => {
	test.use( { storageState: ADMIN_STATE } );

	const PLAYER = 'radplapag/player';

	/**
	 * The player block attributes the test changes.
	 *
	 * @param page     Editor page.
	 * @param clientId Block client ID.
	 */
	function playerAttributesOf( page: Page, clientId: string ) {
		return page.evaluate( ( id ) => {
			// @ts-expect-error -- wp is the editor global.
			const { showImage, showTitle, showLink, accentColor } =
				window.wp.data
					.select( 'core/block-editor' )
					.getBlockAttributes( id );
			return { showImage, showTitle, showLink, accentColor } as {
				showImage: boolean;
				showTitle: boolean;
				showLink: boolean;
				accentColor: string;
			};
		}, clientId );
	}

	test( 'the player block previews the chosen station, its switches and its accent without playing', async ( {
		page,
	} ) => {
		const streamRequests: string[] = [];
		page.on( 'request', ( request ) => {
			if ( /\.(mp3|ogg|m3u8|mpd)(\?|$)/.test( request.url() ) ) {
				streamRequests.push( request.url() );
			}
		} );
		await openNewPost( page );
		const first = page.waitForResponse( ( response ) =>
			decodeURIComponent( response.url() ).includes(
				`/block-renderer/${ PLAYER }?`
			)
		);
		const clientId = await insertBlock( page, PLAYER, {} );
		await first;
		await chooseStation( page, clientId, SCHEDULED_STATION );

		const canvas = await editorCanvas( page );
		const card = canvas.locator( `[data-type="${ PLAYER }"]` );
		await expect(
			card.locator( '.wp-block-radplapag-player__name' )
		).toHaveText( SCHEDULED_STATION );
		await expect(
			card.locator( '.wp-block-radplapag-player__image img' )
		).toBeVisible();
		await expect(
			card.locator( '.wp-block-radplapag-player__link' )
		).toHaveCount( 1 );

		// The Play button of the preview does nothing.
		await card.getByRole( 'button', { name: 'Play', exact: true } ).click();

		const { inspector } = await inspectBlock( page, clientId );
		const toggle = async ( label: string ) => {
			const preview = page.waitForResponse( ( response ) =>
				decodeURIComponent( response.url() ).includes(
					`/block-renderer/${ PLAYER }?`
				)
			);
			await inspector
				.getByRole( 'checkbox', { name: label, exact: true } )
				.click();
			await preview;
		};
		await toggle( 'Show station image' );
		await expect(
			card.locator( '.wp-block-radplapag-player__image' )
		).toHaveCount( 0 );
		await toggle( 'Show station name' );
		await expect(
			card.locator( '.wp-block-radplapag-player__name' )
		).toHaveClass( /wp-block-radplapag-player__visually-hidden/ );
		await toggle( 'Show player page link' );
		await expect(
			card.locator( '.wp-block-radplapag-player__link' )
		).toHaveCount( 0 );
		expect( await playerAttributesOf( page, clientId ) ).toMatchObject( {
			showImage: false,
			showTitle: false,
			showLink: false,
		} );

		const styles = page.getByRole( 'tab', { name: 'Styles' } );
		if ( await styles.count() ) {
			await styles.click();
		}
		const accent = inspector.getByRole( 'button', {
			name: 'Accent',
			exact: true,
		} );
		await expect( accent ).toBeVisible();
		// WP 6.6: one Color panel with Text, Background and Accent; newer WP
		// moves Text and Background to Typography and Background.
		const textColor = inspector.getByRole( 'button', {
			name: 'Color Text styles',
			exact: true,
		} );
		// The admin body names the WordPress branch, such as branch-6-6.
		const isWp66 = await page.evaluate( () =>
			document.body.classList.contains( 'branch-6-6' )
		);
		if ( isWp66 ) {
			await expect( textColor ).toBeVisible();
			await expect(
				inspector.getByRole( 'button', {
					name: 'Color Background styles',
					exact: true,
				} )
			).toBeVisible();
		} else {
			await expect( textColor ).toBeHidden();
		}
		const preview = page.waitForResponse( ( response ) =>
			decodeURIComponent( response.url() ).includes(
				'attributes[accentColor]=#'
			)
		);
		await accent.click();
		await page
			.locator( '.components-circular-option-picker__option' )
			.first()
			.click();
		await preview;
		const { accentColor } = await playerAttributesOf( page, clientId );
		expect( accentColor ).toMatch( /^#[0-9a-fA-F]{3,8}$/ );
		await expect(
			card.locator( '.wp-block-radplapag-player' )
		).toHaveAttribute(
			'style',
			new RegExp( `--radplapag-player-accent:${ accentColor }`, 'i' )
		);

		expect( streamRequests ).toEqual( [] );
	} );

	// Vertical by default, horizontal by name (ADR 0102).
	test( 'the player block offers the vertical style and previews it', async ( {
		page,
	} ) => {
		await openNewPost( page );
		const first = page.waitForResponse( ( response ) =>
			decodeURIComponent( response.url() ).includes(
				`/block-renderer/${ PLAYER }?`
			)
		);
		const clientId = await insertBlock( page, PLAYER, {} );
		await first;
		await chooseStation( page, clientId, SCHEDULED_STATION );
		// The wrapper is the card in the editor: a fresh block is a grid with the
		// button in the middle column.
		const canvas = await editorCanvas( page );
		const card = canvas.locator( `[data-type="${ PLAYER }"]` );
		await expect( card ).toHaveCSS( 'display', 'grid' );
		await expect(
			card.locator( '.wp-block-radplapag-player__button' )
		).toHaveCSS( 'grid-column-start', '2' );
		// The parts of the card are laid out by the wrapper, as on the front: the
		// div of ServerSideRender makes no box. The image takes the content width.
		await expect(
			card.locator( '.wp-block-radplapag-player__preview' )
		).toHaveCSS( 'display', 'contents' );
		const widths = await card.evaluate( ( element ) => {
			const style = getComputedStyle( element );
			return {
				content:
					element.clientWidth -
					parseFloat( style.paddingLeft ) -
					parseFloat( style.paddingRight ),
				image: element.querySelector( 'img' )!.getBoundingClientRect()
					.width,
			};
		} );
		expect( widths.image ).toBeCloseTo( widths.content, 0 );

		const { inspector } = await inspectBlock( page, clientId );
		// Newer WP keeps the block styles in the Styles tab.
		const styles = page.getByRole( 'tab', { name: 'Styles' } );
		if ( await styles.count() ) {
			await styles.click();
		}
		// WP 7.2 offers the styles as a segmented control (radios); older WP as
		// buttons, the chosen one with is-active.
		const radios = inspector.getByRole( 'radiogroup', { name: 'Styles' } );
		await expect(
			radios.or(
				inspector.getByRole( 'button', {
					name: 'Vertical',
					exact: true,
				} )
			)
		).toBeVisible();
		const segmented = ( await radios.count() ) > 0;
		const style = ( name: string ) =>
			inspector.getByRole( segmented ? 'radio' : 'button', {
				name,
				exact: true,
			} );
		if ( segmented ) {
			await expect( style( 'Vertical' ) ).toBeChecked();
		} else {
			await expect( style( 'Vertical' ) ).toHaveClass( /is-active/ );
		}
		await expect( style( 'Default' ) ).toHaveCount( 0 );
		await style( 'Horizontal' ).click();

		const className = await page.evaluate(
			( id ) =>
				// @ts-expect-error -- wp is the editor global.
				window.wp.data
					.select( 'core/block-editor' )
					.getBlockAttributes( id ).className as string,
			clientId
		);
		expect( className ).toBe( 'is-style-horizontal' );
		// The card inside the preview takes no vertical rule: the image is back
		// to 64px, to the left of the text.
		await expect( card ).toHaveClass( /is-style-horizontal/ );
		await expect( card ).toHaveCSS( 'display', 'flex' );
		await expect( card.locator( 'img' ) ).toHaveCSS( 'width', '64px' );
	} );

	test( 'the player block preview lays out the card as the front', async ( {
		page,
	} ) => {
		await openNewPost( page );
		const first = page.waitForResponse( ( response ) =>
			decodeURIComponent( response.url() ).includes(
				`/block-renderer/${ PLAYER }?`
			)
		);
		const clientId = await insertBlock( page, PLAYER, {
			className: 'is-style-horizontal',
		} );
		await first;
		await chooseStation( page, clientId, SCHEDULED_STATION );
		const canvas = await editorCanvas( page );
		const card = canvas.locator( `[data-type="${ PLAYER }"]` );
		await expect(
			card.locator( '.wp-block-radplapag-player__button' )
		).toBeVisible();

		// Horizontal: image, text and button side by side in one row.
		const boxes = await card.evaluate( ( element ) =>
			[ 'image', 'info', 'button' ].map( ( part ) => {
				const box = element
					.querySelector( `.wp-block-radplapag-player__${ part }` )!
					.getBoundingClientRect();
				return { left: box.left, top: box.top, bottom: box.bottom };
			} )
		);
		const [ image, info, button ] = boxes;
		expect( info.left ).toBeGreaterThan( image.left );
		expect( button.left ).toBeGreaterThan( info.left );
		expect( button.top ).toBeLessThan( info.bottom );
		expect( info.top ).toBeLessThan( image.bottom );
	} );

	// A7 of spec 0043: the preview takes the font size, colors and padding of
	// the block panel on its wrapper, which is the card in the editor.
	test( 'the player block previews the panel options', async ( { page } ) => {
		await openNewPost( page );
		const { stationId } = await editorStation( page, SCHEDULED_STATION );
		const preview = page.waitForResponse( ( response ) =>
			decodeURIComponent( response.url() ).includes(
				`/block-renderer/${ PLAYER }?`
			)
		);
		await page.evaluate(
			( [ blockName, id ] ) => {
				// @ts-expect-error -- wp is the editor global.
				const { blocks, data } = window.wp;
				const block = blocks.createBlock( blockName, {
					stationId: id,
					style: {
						typography: { fontSize: '24px' },
						color: { text: '#1a1a1a', background: '#f0f0f0' },
						spacing: {
							padding: {
								top: '40px',
								right: '40px',
								bottom: '40px',
								left: '40px',
							},
						},
					},
				} );
				data.dispatch( 'core/block-editor' ).insertBlocks( [ block ] );
			},
			[ PLAYER, stationId ] as const
		);
		await preview;

		const canvas = await editorCanvas( page );
		const card = canvas.locator( `[data-type="${ PLAYER }"]` );
		await expect(
			card.locator( '.wp-block-radplapag-player__name' )
		).toHaveText( SCHEDULED_STATION );
		await expect( card ).toHaveCSS( 'color', 'rgb(26, 26, 26)' );
		// The texts and the link take it too; the chip keeps its red.
		for ( const part of [ 'name', 'on-air', 'link' ] ) {
			await expect(
				card.locator( `.wp-block-radplapag-player__${ part }` )
			).toHaveCSS( 'color', 'rgb(26, 26, 26)' );
		}
		await expect( card ).toHaveCSS(
			'background-color',
			'rgb(240, 240, 240)'
		);
		for ( const side of [ 'top', 'right', 'bottom', 'left' ] ) {
			await expect( card ).toHaveCSS( `padding-${ side }`, '40px' );
		}
		// The theme may make the 24px fluid (clamp), smaller in a narrow canvas;
		// the line of the radio show stays 0.75em of the card.
		const sizes = await card.evaluate( ( element ) => ( {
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

	// ADR 0114: in the preview too, a box only with a chosen background.
	for ( const [ name, color, box ] of [
		[ 'only a text color', { text: '#1a1a1a' }, false ],
		[ 'only a background', { background: '#f0f0f0' }, true ],
	] as const ) {
		test( `the player block preview with ${ name } is a box only with the background`, async ( {
			page,
		} ) => {
			await openNewPost( page );
			const { stationId } = await editorStation(
				page,
				SCHEDULED_STATION
			);
			const preview = page.waitForResponse( ( response ) =>
				decodeURIComponent( response.url() ).includes(
					`/block-renderer/${ PLAYER }?`
				)
			);
			await page.evaluate(
				( [ blockName, id, chosen ] ) => {
					// @ts-expect-error -- wp is the editor global.
					const { blocks, data } = window.wp;
					const block = blocks.createBlock( blockName, {
						stationId: id,
						style: { color: chosen },
					} );
					data.dispatch( 'core/block-editor' ).insertBlocks( [
						block,
					] );
				},
				[ PLAYER, stationId, color ] as const
			);
			await preview;

			const canvas = await editorCanvas( page );
			const card = canvas.locator( `[data-type="${ PLAYER }"]` );
			await expect(
				card.locator( '.wp-block-radplapag-player__name' )
			).toHaveText( SCHEDULED_STATION );
			await expect( card ).toHaveCSS(
				'background-color',
				box ? 'rgb(240, 240, 240)' : 'rgba(0, 0, 0, 0)'
			);
			if ( ! box ) {
				await expect( card ).toHaveCSS( 'color', 'rgb(26, 26, 26)' );
			}
			await expect( card ).toHaveCSS(
				'padding-top',
				box ? '16px' : '0px'
			);
			await expect( card ).toHaveCSS(
				'border-top-left-radius',
				box ? '8px' : '0px'
			);
		} );
	}

	// ADR 0107: in the preview, a click on the image selects the block and opens
	// no tab.
	test( 'the player block preview does not open the player page from the image', async ( {
		page,
	} ) => {
		await openNewPost( page );
		const first = page.waitForResponse( ( response ) =>
			decodeURIComponent( response.url() ).includes(
				`/block-renderer/${ PLAYER }?`
			)
		);
		const clientId = await insertBlock( page, PLAYER, {} );
		await first;
		await chooseStation( page, clientId, SCHEDULED_STATION );

		const canvas = await editorCanvas( page );
		const image = canvas.locator(
			`[data-type="${ PLAYER }"] .wp-block-radplapag-player__image-link`
		);
		await expect( image ).toHaveCSS( 'pointer-events', 'none' );
	} );

	test( 'the player block without a station previews its notice', async ( {
		page,
	} ) => {
		await openNewPost( page );
		const preview = page.waitForResponse( ( response ) =>
			decodeURIComponent( response.url() ).includes(
				`/block-renderer/${ PLAYER }?`
			)
		);
		const clientId = await insertBlock( page, PLAYER, {
			stationIndex: 999,
		} );
		await preview;
		const { inspector, select } = await inspectBlock( page, clientId );
		await expect( inspector ).toContainText( MISSING_NOTICE );
		await expect( select ).toHaveValue( '' );
		const canvas = await editorCanvas( page );
		await expect(
			canvas.locator( `[data-type="${ PLAYER }"] .is-empty` )
		).toContainText( 'Radio Player: choose a published radio station.' );
	} );
} );

/**
 * Spec 0043, A7 and A10: now-playing is a card (ADR 0110). Sizes are measured
 * against the font size of the card, so a theme's base size does not matter.
 */
const ROTATION_STATION = 'E2E Rotation';

/** The options of the block panel, as the editor saves them (A7). */
const PANEL_STYLE = {
	typography: { fontSize: '24px', lineHeight: '2' },
	color: { text: '#1a1a1a', background: '#f0f0f0' },
	spacing: {
		padding: { top: '40px', right: '40px', bottom: '40px', left: '40px' },
	},
};

/**
 * What the card shows: its box, the chip, the image and the sizes of its texts
 * relative to the card.
 *
 * @param card The element that paints the card: the block wrapper.
 */
function nowPlayingCard( card: ReturnType< Page[ 'locator' ] > ) {
	return card.evaluate( ( element ) => {
		const style = ( node: Element ) => getComputedStyle( node );
		const size = ( node: Element ) => parseFloat( style( node ).fontSize );
		const box = ( node: Element ) => node.getBoundingClientRect();
		const part = ( name: string ) =>
			element.querySelector(
				`.wp-block-radplapag-now-playing__${ name }`
			);
		const current = part( 'current' )!;
		const upcoming = part( 'upcoming' )!;
		const image = current.querySelector( 'img' );
		const chip = part( 'chip' )!;
		return {
			background: style( element ).backgroundColor,
			color: style( element ).color,
			parentColor: style( element.parentElement! ).color,
			radius: style( element ).borderTopLeftRadius,
			padding: style( element ).paddingTop,
			width: box( element ).width,
			cards: element.querySelectorAll( '.wp-block-radplapag-now-playing' )
				.length,
			innerDisplay: Array.from(
				element.querySelectorAll( '.wp-block-radplapag-now-playing' )
			).map( ( inner ) => style( inner ).display ),
			chip: {
				text: chip.textContent,
				color: style( chip ).color,
				border: style( chip ).borderTopColor,
			},
			image: image && {
				width: box( image ).width,
				height: box( image ).height,
				left: box( image ).left,
				right: box( image ).right,
				articleWidth: box( current ).width,
			},
			metaLeft: box( current.querySelector( 'p' )! ).left,
			meta: size( current.querySelector( 'p' )! ) / size( element ),
			name:
				size( current.querySelector( '.wp-block-title' )! ) /
				size( element ),
			upcomingName:
				size( upcoming.querySelector( '.wp-block-title' )! ) /
				size( element ),
			upcomingBorder: style( upcoming ).borderTopWidth,
			upcomingBelow: box( upcoming ).top >= box( current ).bottom,
		};
	} );
}

/**
 * Checks that the card takes the colors of the theme and, with no background
 * chosen, makes no box (ADR 0114, A1 of spec 0045).
 *
 * @param layout The card, as nowPlayingCard() reads it.
 */
function expectThemeColors(
	layout: Awaited< ReturnType< typeof nowPlayingCard > >
) {
	expect( layout.background ).toBe( 'rgba(0, 0, 0, 0)' );
	expect( layout.color ).toBe( layout.parentColor );
	expect( layout.radius ).toBe( '0px' );
	expect( layout.padding ).toBe( '0px' );
}

/**
 * Checks the vertical card, the default style: the colors of the theme, the
 * red chip, at most 320px with a square image at the whole width, and «Up
 * Next» below the line (A10 of spec 0043; ADR 0114).
 *
 * @param card The block wrapper.
 */
async function expectVerticalCard( card: ReturnType< Page[ 'locator' ] > ) {
	const layout = await nowPlayingCard( card );
	expectThemeColors( layout );
	expect( layout.width ).toBeLessThanOrEqual( 320 );
	expect( layout.chip.text ).toBe( 'On Air' );
	expect( layout.chip.color ).toBe( 'rgb(244, 67, 54)' );
	expect( layout.chip.border ).toBe( 'rgb(244, 67, 54)' );
	expect( layout.image!.width ).toBeCloseTo( layout.image!.articleWidth, 0 );
	expect( layout.image!.height ).toBeCloseTo( layout.image!.width, 0 );
	expect( layout.meta ).toBeCloseTo( 0.75, 2 );
	expect( layout.name ).toBeCloseTo( 1.25, 2 );
	expect( layout.upcomingName ).toBeCloseTo( 0.9375, 2 );
	expect( layout.upcomingBorder ).toBe( '1px' );
	expect( layout.upcomingBelow ).toBe( true );
}

/**
 * Checks the horizontal card: the 64px image to the left of the chip.
 *
 * @param card The block wrapper.
 */
async function expectHorizontalCard( card: ReturnType< Page[ 'locator' ] > ) {
	const layout = await nowPlayingCard( card );
	expectThemeColors( layout );
	expect( layout.image!.width ).toBeCloseTo( 64, 0 );
	expect( layout.image!.height ).toBeCloseTo( 64, 0 );
	expect( layout.metaLeft ).toBeGreaterThan( layout.image!.right );
	expect( layout.width ).toBeGreaterThan( 320 );
}

/**
 * Checks the panel options on the card, that the line of the time slot keeps
 * its 0.75em of the chosen size and that the texts take the line height (A7).
 *
 * @param card The block wrapper.
 */
async function expectNowPlayingPanelOptions(
	card: ReturnType< Page[ 'locator' ] >
) {
	await expect( card ).toHaveCSS( 'color', 'rgb(26, 26, 26)' );
	for ( const part of [ 'meta', 'name' ] ) {
		await expect(
			card.locator( `.wp-block-radplapag-now-playing__${ part }` ).first()
		).toHaveCSS( 'color', 'rgb(26, 26, 26)' );
	}
	await expect( card ).toHaveCSS( 'background-color', 'rgb(240, 240, 240)' );
	for ( const side of [ 'top', 'right', 'bottom', 'left' ] ) {
		await expect( card ).toHaveCSS( `padding-${ side }`, '40px' );
	}
	// The theme may make the 24px fluid (clamp), smaller in a narrow canvas.
	const sizes = await card.evaluate( ( element ) => ( {
		block: parseFloat( getComputedStyle( element ).fontSize ),
		time: parseFloat(
			getComputedStyle(
				element.querySelector(
					'.wp-block-radplapag-now-playing__meta'
				)!
			).fontSize
		),
	} ) );
	expect( sizes.block ).toBeGreaterThan( 20 );
	expect( sizes.block ).toBeLessThanOrEqual( 24 );
	expect( sizes.time ).toBeCloseTo( sizes.block * 0.75, 1 );
	// The line height of the panel reaches the name and the line of the chip.
	const lineHeights = await card.evaluate( ( element ) =>
		[ 'meta', 'name' ].map( ( name ) => {
			const style = getComputedStyle(
				element.querySelector(
					`.wp-block-radplapag-now-playing__${ name }`
				)!
			);
			return (
				parseFloat( style.lineHeight ) / parseFloat( style.fontSize )
			);
		} )
	);
	for ( const ratio of lineHeights ) {
		expect( ratio ).toBeCloseTo( 2, 1 );
	}
}

test.describe( 'blocks: now-playing layout', () => {
	test( 'now-playing is a vertical card by default on the front end', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'now-playing-layout' ] );
		const cards = page.locator( '.wp-block-radplapag-now-playing' );
		await expect( cards ).toHaveCount( 5 );
		await expect( cards.first().locator( 'article' ) ).toHaveCount( 2 );
		await expectVerticalCard( cards.first() );
	} );

	test( 'now-playing applies the panel options on the front end', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'now-playing-layout' ] );
		await expectNowPlayingPanelOptions(
			page.locator( '.wp-block-radplapag-now-playing' ).nth( 1 )
		);
	} );

	test( 'now-playing has a horizontal style on the front end', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'now-playing-layout' ] );
		await expectHorizontalCard(
			page.locator(
				'.wp-block-radplapag-now-playing.is-style-horizontal'
			)
		);
	} );

	// Classic themes give images long margins with long selectors (Twenty Twenty:
	// .wp-block-image:not(…)…, 40px); the image of the card keeps its own.
	test( 'now-playing keeps the image margins with a theme that sets them', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'now-playing-layout' ] );
		await page.addStyleTag( {
			content:
				'body figure.wp-block-image:not(.alignwide):not(.alignfull):not(.alignleft):not(.alignright):not(.a) { margin: 40px 0; }',
		} );
		const figure = page
			.locator( '.wp-block-radplapag-now-playing' )
			.first()
			.locator( 'figure' );
		const margins = await figure.evaluate( ( element ) => {
			const style = getComputedStyle( element );
			return {
				top: parseFloat( style.marginTop ),
				bottom: parseFloat( style.marginBottom ),
				size: parseFloat( style.fontSize ),
			};
		} );
		expect( margins.top ).toBe( 0 );
		expect( margins.bottom ).toBeCloseTo( margins.size * 0.375, 1 );
		const horizontal = page.locator(
			'.wp-block-radplapag-now-playing.is-style-horizontal figure'
		);
		await expect( horizontal ).toHaveCSS( 'margin', '0px 16px 0px 0px' );
	} );

	// Only a chosen background makes a box, as schedule (ADR 0114, A2 of
	// spec 0045): a chosen text color alone leaves the card on the page.
	test( 'now-playing makes a box only with a chosen background', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'now-playing-layout' ] );
		const cards = page.locator( '.wp-block-radplapag-now-playing' );
		const textOnly = await nowPlayingCard( cards.nth( 3 ) );
		expect( textOnly.color ).toBe( 'rgb(26, 26, 26)' );
		expect( textOnly.background ).toBe( 'rgba(0, 0, 0, 0)' );
		expect( textOnly.padding ).toBe( '0px' );
		expect( textOnly.radius ).toBe( '0px' );
		const backgroundOnly = await nowPlayingCard( cards.nth( 4 ) );
		expect( backgroundOnly.background ).toBe( 'rgb(240, 240, 240)' );
		expect( backgroundOnly.color ).toBe( backgroundOnly.parentColor );
		expect( backgroundOnly.padding ).toBe( '16px' );
		expect( backgroundOnly.radius ).toBe( '8px' );
	} );
} );

/**
 * Inserts a block with the given attributes and waits for its preview.
 *
 * @param page       Editor page.
 * @param blockName  Block name.
 * @param attributes Block attributes.
 */
async function insertWithPreview(
	page: Page,
	blockName: string,
	attributes: Record< string, unknown >
) {
	const preview = page.waitForResponse( ( response ) =>
		decodeURIComponent( response.url() ).includes(
			`/block-renderer/${ blockName }?`
		)
	);
	await page.evaluate(
		( [ name, attrs ] ) => {
			// @ts-expect-error -- wp is the editor global.
			const { blocks, data } = window.wp;
			data.dispatch( 'core/block-editor' ).insertBlocks( [
				blocks.createBlock( name, attrs ),
			] );
		},
		[ blockName, attributes ] as const
	);
	await preview;
	const canvas = await editorCanvas( page );
	return canvas.locator( `[data-type="${ blockName }"]` );
}

test.describe( 'blocks: now-playing layout in the editor', () => {
	test.use( { storageState: ADMIN_STATE } );

	const NOW_PLAYING = 'radplapag/now-playing';

	/**
	 * Inserts now-playing with the given attributes and waits for its preview.
	 *
	 * @param page       Editor page.
	 * @param attributes Block attributes.
	 */
	function insertNowPlaying(
		page: Page,
		attributes: Record< string, unknown >
	) {
		return insertWithPreview( page, NOW_PLAYING, attributes );
	}

	test( 'now-playing previews one vertical card', async ( { page } ) => {
		await openNewPost( page );
		const { stationId } = await editorStation( page, ROTATION_STATION );
		const block = await insertNowPlaying( page, { stationId } );
		await expect( block.locator( 'article' ) ).toHaveCount( 2 );
		await expectVerticalCard( block );
		// The card inside ServerSideRender makes no box of its own.
		const layout = await nowPlayingCard( block );
		expect( layout.innerDisplay ).toEqual( [ 'contents' ] );
	} );

	test( 'now-playing previews the horizontal style', async ( { page } ) => {
		await openNewPost( page );
		const { stationId } = await editorStation( page, ROTATION_STATION );
		const block = await insertNowPlaying( page, {
			stationId,
			className: 'is-style-horizontal',
		} );
		await expect( block.locator( 'article' ) ).toHaveCount( 2 );
		await expectHorizontalCard( block );
	} );

	test( 'now-playing previews a box only with a chosen background', async ( {
		page,
	} ) => {
		await openNewPost( page );
		const { stationId } = await editorStation( page, ROTATION_STATION );
		const block = await insertNowPlaying( page, {
			stationId,
			style: { color: { background: '#f0f0f0' } },
		} );
		await expect( block.locator( 'article' ) ).toHaveCount( 2 );
		const layout = await nowPlayingCard( block );
		expect( layout.background ).toBe( 'rgb(240, 240, 240)' );
		expect( layout.padding ).toBe( '16px' );
		expect( layout.radius ).toBe( '8px' );
	} );

	test( 'now-playing previews no box with only a chosen text color', async ( {
		page,
	} ) => {
		await openNewPost( page );
		const { stationId } = await editorStation( page, ROTATION_STATION );
		const block = await insertNowPlaying( page, {
			stationId,
			style: { color: { text: '#1a1a1a' } },
		} );
		await expect( block.locator( 'article' ) ).toHaveCount( 2 );
		const layout = await nowPlayingCard( block );
		expect( layout.color ).toBe( 'rgb(26, 26, 26)' );
		expect( layout.background ).toBe( 'rgba(0, 0, 0, 0)' );
		expect( layout.padding ).toBe( '0px' );
		expect( layout.radius ).toBe( '0px' );
	} );

	test( 'now-playing previews the panel options', async ( { page } ) => {
		await openNewPost( page );
		const { stationId } = await editorStation( page, ROTATION_STATION );
		const block = await insertNowPlaying( page, {
			stationId,
			style: PANEL_STYLE,
		} );
		await expect( block.locator( 'article' ) ).toHaveCount( 2 );
		await expectNowPlayingPanelOptions( block );
	} );

	test( 'now-playing previews its notice with a dashed border', async ( {
		page,
	} ) => {
		await openNewPost( page );
		const { stationId } = await editorStation( page, UNSCHEDULED_STATION );
		const block = await insertNowPlaying( page, { stationId } );
		const notice = block.locator( '.is-empty > .wp-block-group' );
		await expect( notice ).toContainText( 'On Air: nothing to show' );
		const box = await notice.evaluate( ( element ) => {
			const style = getComputedStyle( element );
			return {
				width: style.borderTopWidth,
				borderStyle: style.borderTopStyle,
				borderColor: style.borderTopColor,
				color: style.color,
				opacity: style.opacity,
				padding:
					parseFloat( style.paddingTop ) /
					parseFloat( style.fontSize ),
			};
		} );
		expect( box.width ).toBe( '1px' );
		expect( box.borderStyle ).toBe( 'dashed' );
		expect( box.borderColor ).toBe( box.color );
		expect( box.opacity ).toBe( '0.6' );
		expect( box.padding ).toBeCloseTo( 1, 2 );
	} );
} );

/**
 * Spec 0043, A5, A7 and A11: the schedule card, its sizes measured against
 * what they are relative to, so a theme's base size does not matter.
 */
const ALWAYS_STATION = 'E2E Always On Air';

/**
 * The schedule card: its box, the sizes of the parts and where they sit.
 *
 * @param card The block wrapper (in the editor, the one with the panel options).
 */
function scheduleCard( card: ReturnType< Page[ 'locator' ] > ) {
	return card.evaluate( ( element ) => {
		const style = ( node: Element ) => getComputedStyle( node );
		const size = ( node: Element ) => parseFloat( style( node ).fontSize );
		const box = ( node: Element ) => node.getBoundingClientRect();
		const days = Array.from(
			element.querySelectorAll( '.wp-block-radplapag-schedule__day' )
		);
		const heading = days[ 0 ].querySelector( '.wp-block-heading' )!;
		const slot = days[ 0 ].querySelector(
			'.wp-block-radplapag-schedule__slot'
		)!;
		const time = slot.querySelector(
			'.wp-block-radplapag-schedule__time'
		)!;
		const name = slot.querySelector(
			'.wp-block-radplapag-schedule__name'
		)!;
		const descriptions = Array.from(
			element.querySelectorAll(
				'.wp-block-radplapag-schedule__description > p'
			)
		);
		return {
			background: style( element ).backgroundColor,
			color: style( element ).color,
			parentColor: style( element.parentElement! ).color,
			radius: style( element ).borderTopLeftRadius,
			padding: style( element ).paddingTop,
			cards: element.querySelectorAll( '.wp-block-radplapag-schedule' )
				.length,
			innerDisplay: Array.from(
				element.querySelectorAll( '.wp-block-radplapag-schedule' )
			).map( ( inner ) => style( inner ).display ),
			heading: size( heading ) / size( days[ 0 ] ),
			headingTransform: style( heading ).textTransform,
			listStyle: style( slot ).listStyleType,
			time: size( time ) / size( slot ),
			timeLeftOfName: box( time ).right <= box( name ).left,
			descriptions: descriptions.map(
				( paragraph ) => size( paragraph ) / size( slot )
			),
			secondDayBorder: days[ 1 ]
				? style( days[ 1 ] ).borderTopWidth
				: null,
			daysInRow: days.filter(
				( day ) => Math.abs( box( day ).top - box( days[ 0 ] ).top ) < 1
			).length,
		};
	} );
}

/**
 * Checks the schedule with the colors of the theme and both descriptions: no
 * background, padding or radius of its own (A5, A11).
 *
 * @param card The block wrapper.
 */
async function expectScheduleCard( card: ReturnType< Page[ 'locator' ] > ) {
	const layout = await scheduleCard( card );
	expect( layout.background ).toBe( 'rgba(0, 0, 0, 0)' );
	expect( layout.color ).toBe( layout.parentColor );
	expect( layout.padding ).toBe( '0px' );
	expect( layout.radius ).toBe( '0px' );
	expect( layout.heading ).toBeCloseTo( 0.75, 2 );
	expect( layout.headingTransform ).toBe( 'uppercase' );
	expect( layout.listStyle ).toBe( 'none' );
	expect( layout.time ).toBeCloseTo( 0.875, 2 );
	expect( layout.timeLeftOfName ).toBe( true );
	// A description and an extended description per slot, but H has no extended one (C6).
	expect( layout.descriptions.length ).toBeGreaterThan( GRID_DAYS.length );
	for ( const description of layout.descriptions ) {
		expect( description ).toBeCloseTo( 0.875, 2 );
	}
	expect( layout.secondDayBorder ).toBe( '1px' );
	expect( layout.daysInRow ).toBe( 1 );
}

/**
 * Checks the radio show on air: the red chip before the name, the band and the
 * link only on the name (A11).
 *
 * @param card The block wrapper of a station always on air.
 */
async function expectScheduleOnAir( card: ReturnType< Page[ 'locator' ] > ) {
	const live = card.locator( 'li.is-live' ).first();
	const chip = live.locator( '.wp-block-radplapag-schedule__chip' );
	await expect( chip ).toHaveText( 'On Air' );
	await expect( chip ).toHaveCSS( 'color', 'rgb(244, 67, 54)' );
	await expect( chip ).toHaveCSS( 'border-top-color', 'rgb(244, 67, 54)' );
	await expect( live ).not.toHaveCSS(
		'background-color',
		'rgba(0, 0, 0, 0)'
	);
	await expect(
		live.locator( '.wp-block-radplapag-schedule__time a' )
	).toHaveCount( 0 );
}

/**
 * Checks the panel options on the element that carries them, and that the
 * texts keep their em of the chosen size (A7).
 *
 * @param wrapper The element with the panel options.
 */
async function expectSchedulePanelOptions(
	wrapper: ReturnType< Page[ 'locator' ] >
) {
	await expect( wrapper ).toHaveCSS( 'color', 'rgb(26, 26, 26)' );
	await expect( wrapper.locator( 'li p' ).first() ).toHaveCSS(
		'color',
		'rgb(26, 26, 26)'
	);
	await expect( wrapper ).toHaveCSS(
		'background-color',
		'rgb(240, 240, 240)'
	);
	for ( const side of [ 'top', 'right', 'bottom', 'left' ] ) {
		await expect( wrapper ).toHaveCSS( `padding-${ side }`, '40px' );
	}
	// With a background, a card.
	await expect( wrapper ).toHaveCSS( 'border-top-left-radius', '8px' );
	// The theme may make the 24px fluid (clamp), smaller in a narrow canvas.
	const sizes = await wrapper.evaluate( ( element ) => {
		const size = ( selector: string ) =>
			parseFloat(
				getComputedStyle( element.querySelector( selector )! ).fontSize
			);
		return {
			block: parseFloat( getComputedStyle( element ).fontSize ),
			heading: size( 'section > .wp-block-heading' ),
			time: size( '.wp-block-radplapag-schedule__time' ),
			description: size(
				'.wp-block-radplapag-schedule__description > p'
			),
		};
	} );
	expect( sizes.block ).toBeGreaterThan( 20 );
	expect( sizes.block ).toBeLessThanOrEqual( 24 );
	expect( sizes.heading ).toBeCloseTo( sizes.block * 0.75, 1 );
	expect( sizes.time ).toBeCloseTo( sizes.block * 0.875, 1 );
	expect( sizes.description ).toBeCloseTo( sizes.block * 0.875, 1 );
}

test.describe( 'blocks: schedule layout', () => {
	test( 'schedule takes the colors of the theme on the front end', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'schedule-layout' ] );
		const render = page.locator( '.wp-block-radplapag-schedule' );
		await expect( render ).toHaveCount( 2 );
		await expectScheduleCard( render.first() );
	} );

	test( 'schedule applies the panel options on the front end', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'schedule-layout' ] );
		await expectSchedulePanelOptions(
			page.locator( '.wp-block-radplapag-schedule' ).nth( 1 )
		);
	} );

	test( 'schedule keeps the days and descriptions together with a theme that spaces groups', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'schedule-layout' ] );
		// Twenty Twenty: .wp-block-group:not(.alignwide):not(…)…, 40px.
		await page.addStyleTag( {
			content:
				'body .wp-block-group:not(.alignwide):not(.alignfull):not(.alignleft):not(.alignright):not(.a) { margin: 40px 0; }',
		} );
		const descriptions = page
			.locator( '.wp-block-radplapag-schedule' )
			.first()
			.locator( '.wp-block-radplapag-schedule__description' );
		await expect( descriptions.first() ).toHaveCSS( 'margin', '0px' );
		await expect( descriptions.nth( 1 ) ).toHaveCSS( 'margin', '0px' );
		const days = page
			.locator( '.wp-block-radplapag-schedule' )
			.first()
			.locator( '.wp-block-radplapag-schedule__day' );
		await expect( days.first() ).toHaveCSS( 'margin', '0px' );
		await expect( days.nth( 1 ) ).toHaveCSS( 'margin', '0px' );
	} );

	test( 'schedule lets the theme set the padding of the card', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'schedule-layout' ] );
		// A background chosen in the panel, without padding: a card of 16px.
		const card = page.locator( '.wp-block-radplapag-schedule' ).first();
		await card.evaluate( ( element ) =>
			element.classList.add( 'has-background' )
		);
		await expect( card ).toHaveCSS( 'padding-top', '16px' );
		// The padding of the block in theme.json, as WordPress prints it, wins.
		await page.addStyleTag( {
			content:
				':root :where(.wp-block-radplapag-schedule) { padding: 4px; }',
		} );
		await expect( card ).toHaveCSS( 'padding-top', '4px' );
		await expect( card ).toHaveCSS( 'border-top-left-radius', '8px' );
	} );

	test( 'schedule marks the radio show on air on the front end', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'blocks-always-on' ] );
		await expectScheduleOnAir(
			page.locator( '.wp-block-radplapag-schedule' )
		);
	} );
} );

test.describe( 'blocks: schedule layout in the editor', () => {
	test.use( { storageState: ADMIN_STATE } );

	const SCHEDULE = 'radplapag/schedule';

	test( 'schedule previews one block with the colors of the theme', async ( {
		page,
	} ) => {
		await openNewPost( page );
		const { stationId } = await editorStation( page, SCHEDULED_STATION );
		const block = await insertWithPreview( page, SCHEDULE, {
			stationId,
			showExtendedDescription: true,
		} );
		await expect( block.locator( 'section' ) ).toHaveCount(
			GRID_DAYS.length
		);
		await expectScheduleCard( block );
		const layout = await scheduleCard( block );
		expect( layout.cards ).toBe( 1 );
		expect( layout.innerDisplay ).toEqual( [ 'contents' ] );
	} );

	test( 'schedule previews the radio show on air', async ( { page } ) => {
		await openNewPost( page );
		const { stationId } = await editorStation( page, ALWAYS_STATION );
		const block = await insertWithPreview( page, SCHEDULE, { stationId } );
		await expectScheduleOnAir( block );
	} );

	test( 'schedule previews the panel options', async ( { page } ) => {
		await openNewPost( page );
		const { stationId } = await editorStation( page, SCHEDULED_STATION );
		const block = await insertWithPreview( page, SCHEDULE, {
			stationId,
			style: PANEL_STYLE,
		} );
		await expect( block.locator( 'section' ) ).toHaveCount(
			GRID_DAYS.length
		);
		await expectSchedulePanelOptions( block );
	} );
} );

/**
 * Spec 0043, A5, A7 and A12: what programs-list shows, measured against what
 * the sizes are relative to, so a theme's base size does not matter.
 *
 * @param card The block wrapper, with images, descriptions and times.
 */
function programsListCard( card: ReturnType< Page[ 'locator' ] > ) {
	return card.evaluate( ( element ) => {
		const style = ( node: Element ) => getComputedStyle( node );
		const size = ( node: Element ) => parseFloat( style( node ).fontSize );
		const box = ( node: Element ) => node.getBoundingClientRect();
		const articles = Array.from( element.querySelectorAll( 'article' ) );
		const all = ( selector: string ) =>
			Array.from( element.querySelectorAll( selector ) );
		return {
			background: style( element ).backgroundColor,
			color: style( element ).color,
			parentColor: style( element.parentElement! ).color,
			radius: style( element ).borderTopLeftRadius,
			padding: style( element ).paddingTop,
			cards: element.querySelectorAll(
				'.wp-block-radplapag-programs-list'
			).length,
			innerDisplay: all( '.wp-block-radplapag-programs-list' ).map(
				( inner ) => style( inner ).display
			),
			articles: articles.length,
			titles: all( 'article > .wp-block-title' ).map( ( title ) => ( {
				size: size( title ) / size( title.parentElement! ),
				weight: style( title ).fontWeight,
				family: style( title ).fontFamily,
				blockFamily: style( title.parentElement! ).fontFamily,
			} ) ),
			images: all( 'article > figure.wp-block-image' ).map(
				( figure ) => {
					const image = figure.querySelector( 'img' )!;
					const title =
						figure.parentElement!.querySelector(
							'.wp-block-title'
						)!;
					return {
						width:
							box( image ).width / size( figure.parentElement! ),
						square: Math.abs(
							box( image ).width - box( image ).height
						),
						fit: style( image ).objectFit,
						leftOfTitle: box( figure ).right <= box( title ).left,
						top: Math.abs( box( figure ).top - box( title ).top ),
					};
				}
			),
			descriptions: all( 'article > .wp-block-group > p' ).map(
				( paragraph ) =>
					size( paragraph ) / size( paragraph.closest( 'article' )! )
			),
			times: all( 'article > ul > li' ).map( ( item ) => ( {
				size: size( item ) / size( item.closest( 'article' )! ),
				listStyle: style( item ).listStyleType,
			} ) ),
			separators: all( 'hr' ).map( ( hr ) => style( hr ).borderTopWidth ),
		};
	} );
}

/**
 * Checks the design with the colors of the theme (A5, A12): no background,
 * padding or radius of its own; each image square, to the left of its name.
 *
 * @param card The block wrapper.
 */
async function expectProgramsListCard( card: ReturnType< Page[ 'locator' ] > ) {
	const layout = await programsListCard( card );
	expect( layout.background ).toBe( 'rgba(0, 0, 0, 0)' );
	expect( layout.color ).toBe( layout.parentColor );
	expect( layout.padding ).toBe( '0px' );
	expect( layout.radius ).toBe( '0px' );
	expect( layout.articles ).toBe( LETTERS.length );
	expect( layout.titles ).toHaveLength( LETTERS.length );
	for ( const title of layout.titles ) {
		expect( title.size ).toBeCloseTo( 1.25, 2 );
		expect( title.weight ).toBe( '700' );
		expect( title.family ).toBe( title.blockFamily );
	}
	expect( layout.images ).toHaveLength( LETTERS.length );
	for ( const image of layout.images ) {
		expect( image.width ).toBeCloseTo( 7, 1 );
		expect( image.square ).toBeLessThan( 1 );
		expect( image.fit ).toBe( 'cover' );
		expect( image.leftOfTitle ).toBe( true );
		expect( image.top ).toBeLessThan( 1 );
	}
	// A description and an extended description per program, but H has no extended one (C6).
	expect( layout.descriptions.length ).toBe( LETTERS.length * 2 - 1 );
	for ( const description of layout.descriptions ) {
		expect( description ).toBeCloseTo( 0.875, 2 );
	}
	expect( layout.times.length ).toBeGreaterThanOrEqual( LETTERS.length );
	for ( const time of layout.times ) {
		expect( time.size ).toBeCloseTo( 0.875, 2 );
		expect( time.listStyle ).toBe( 'none' );
	}
	expect( layout.separators ).toEqual(
		Array( LETTERS.length - 1 ).fill( '1px' )
	);
}

/**
 * Checks the radio show on air: the red chip at the start of its name, and its
 * time slot not dimmed as the others (A12).
 *
 * @param card The block wrapper of a station always on air.
 */
async function expectProgramsListOnAir(
	card: ReturnType< Page[ 'locator' ] >
) {
	const title = card.locator(
		'article .wp-block-title:has( .wp-block-radplapag-programs-list__chip )'
	);
	await expect( title ).toHaveCount( 1 );
	const chip = title.locator( '.wp-block-radplapag-programs-list__chip' );
	await expect( chip ).toHaveText( 'On Air' );
	await expect( chip ).toHaveCSS( 'color', 'rgb(244, 67, 54)' );
	await expect( chip ).toHaveCSS( 'border-top-color', 'rgb(244, 67, 54)' );
	const chipFirst = await title.evaluate(
		( element ) =>
			element.firstElementChild?.classList.contains(
				'wp-block-radplapag-programs-list__chip'
			) && element.firstChild === element.firstElementChild
	);
	expect( chipFirst ).toBe( true );
	await expect( card.locator( 'li.is-live' ).first() ).toHaveCSS(
		'opacity',
		'1'
	);
	await expect( card.locator( 'li.is-live' ).first() ).not.toContainText(
		'On Air'
	);
}

/**
 * Checks the panel options on the element that carries them, and that the
 * names and times keep their em of the chosen size (A7).
 *
 * @param wrapper The element with the panel options.
 */
async function expectProgramsListPanelOptions(
	wrapper: ReturnType< Page[ 'locator' ] >
) {
	await expect( wrapper ).toHaveCSS( 'color', 'rgb(26, 26, 26)' );
	await expect( wrapper.locator( 'li' ).first() ).toHaveCSS(
		'color',
		'rgb(26, 26, 26)'
	);
	await expect( wrapper ).toHaveCSS(
		'background-color',
		'rgb(240, 240, 240)'
	);
	for ( const side of [ 'top', 'right', 'bottom', 'left' ] ) {
		await expect( wrapper ).toHaveCSS( `padding-${ side }`, '40px' );
	}
	// With a background, a card.
	await expect( wrapper ).toHaveCSS( 'border-top-left-radius', '8px' );
	// The theme may make the 24px fluid (clamp), smaller in a narrow canvas.
	const sizes = await wrapper.evaluate( ( element ) => {
		const size = ( selector: string ) =>
			parseFloat(
				getComputedStyle( element.querySelector( selector )! ).fontSize
			);
		return {
			block: parseFloat( getComputedStyle( element ).fontSize ),
			title: size( 'article > .wp-block-title' ),
			time: size( 'article > ul > li' ),
		};
	} );
	expect( sizes.block ).toBeGreaterThan( 20 );
	expect( sizes.block ).toBeLessThanOrEqual( 24 );
	expect( sizes.title ).toBeCloseTo( sizes.block * 1.25, 1 );
	expect( sizes.time ).toBeCloseTo( sizes.block * 0.875, 1 );
}

test.describe( 'blocks: programs-list layout', () => {
	test( 'programs-list takes the colors of the theme on the front end', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'programs-list-layout' ] );
		const render = page.locator( '.wp-block-radplapag-programs-list' );
		await expect( render ).toHaveCount( 2 );
		await expectProgramsListCard( render.first() );
	} );

	test( 'programs-list makes the images smaller in a narrow block', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'programs-list-layout' ] );
		const card = page
			.locator( '.wp-block-radplapag-programs-list' )
			.first();
		// At most a quarter of the width: 75px of 300.
		const images = await card.evaluate( ( element ) => {
			( element as HTMLElement ).style.width = '300px';
			return Array.from(
				element.querySelectorAll( 'article > figure img' )
			).map( ( image ) => image.getBoundingClientRect().width );
		} );
		expect( images ).toHaveLength( LETTERS.length );
		for ( const width of images ) {
			expect( width ).toBeCloseTo( 75, 0 );
		}
		const layout = await programsListCard( card );
		for ( const image of layout.images ) {
			expect( image.leftOfTitle ).toBe( true );
		}
	} );

	test( 'programs-list keeps the images square with a theme that sizes them', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'programs-list-layout' ] );
		// Twenty Twenty-One writes the size of each image in its style attribute.
		const sides = await page
			.locator( '.wp-block-radplapag-programs-list' )
			.first()
			.evaluate( ( element ) =>
				Array.from(
					element.querySelectorAll( 'article > figure img' )
				).map( ( image ) => {
					image.setAttribute(
						'style',
						'width:100%;height:56.25%;max-width:1280px;'
					);
					const box = image.getBoundingClientRect();
					return box.width - box.height;
				} )
			);
		expect( sides ).toHaveLength( LETTERS.length );
		for ( const difference of sides ) {
			expect( Math.abs( difference ) ).toBeLessThan( 1 );
		}
	} );

	test( 'programs-list keeps its width in a row', async ( { page } ) => {
		await page.goto( readSeed().urls[ 'programs-list-layout' ] );
		// A Row block of core: a flex container that sizes its items by their content.
		const widths = await page
			.locator( '.wp-block-radplapag-programs-list' )
			.first()
			.evaluate( ( element ) => {
				const row = document.createElement( 'div' );
				row.style.display = 'flex';
				element.parentElement!.insertBefore( row, element );
				row.appendChild( element );
				return {
					block: element.getBoundingClientRect().width,
					row: row.getBoundingClientRect().width,
				};
			} );
		expect( widths.block ).toBeGreaterThan( widths.row / 2 );
	} );

	test( 'programs-list keeps its spacing and separators with a theme that styles them', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'programs-list-layout' ] );
		// Twenty Twenty spaces groups and images 40px; with the styles of core
		// blocks (Twenty Twenty-Two), a separator is 100px wide.
		await page.addStyleTag( {
			content:
				'body .wp-block-group:not(.alignwide):not(.alignfull):not(.alignleft):not(.alignright):not(.a) { margin: 40px 0; }' +
				' body figure.wp-block-image:not(.alignwide):not(.alignfull):not(.alignleft):not(.alignright):not(.a) { margin: 40px 0; }' +
				' .wp-block-separator:not(.is-style-wide):not(.is-style-dots) { width: 100px; }',
		} );
		const card = page
			.locator( '.wp-block-radplapag-programs-list' )
			.first();
		const article = card.locator( 'article' ).first();
		await expect( article ).toHaveCSS( 'margin', '0px' );
		const description = article.locator( '> .wp-block-group' ).first();
		await expect( description ).toHaveCSS( 'margin-bottom', '0px' );
		const top = await description.evaluate(
			( element ) =>
				parseFloat( getComputedStyle( element ).marginTop ) /
				parseFloat( getComputedStyle( element ).fontSize )
		);
		expect( top ).toBeCloseTo( 0.375, 2 );
		await expect( article.locator( '> figure' ) ).toHaveCSS(
			'margin',
			'0px'
		);
		const widths = await card.evaluate( ( element ) => ( {
			block: element.getBoundingClientRect().width,
			separator: element.querySelector( 'hr' )!.getBoundingClientRect()
				.width,
		} ) );
		expect( widths.separator ).toBeCloseTo( widths.block, 0 );
	} );

	test( 'programs-list marks the radio show on air on the front end', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'blocks-always-on' ] );
		await expectProgramsListOnAir(
			page.locator( '.wp-block-radplapag-programs-list' )
		);
	} );

	test( 'programs-list applies the panel options on the front end', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'programs-list-layout' ] );
		await expectProgramsListPanelOptions(
			page.locator( '.wp-block-radplapag-programs-list' ).nth( 1 )
		);
	} );
} );

test.describe( 'blocks: programs-list layout in the editor', () => {
	test.use( { storageState: ADMIN_STATE } );

	const PROGRAMS_LIST = 'radplapag/programs-list';

	test( 'programs-list previews one block with the colors of the theme', async ( {
		page,
	} ) => {
		await openNewPost( page );
		const { stationId } = await editorStation( page, SCHEDULED_STATION );
		const block = await insertWithPreview( page, PROGRAMS_LIST, {
			stationId,
		} );
		await expect( block.locator( 'article' ) ).toHaveCount(
			LETTERS.length
		);
		await expectProgramsListCard( block );
		const layout = await programsListCard( block );
		expect( layout.cards ).toBe( 1 );
		expect( layout.innerDisplay ).toEqual( [ 'contents' ] );
	} );

	test( 'programs-list previews the radio show on air', async ( {
		page,
	} ) => {
		await openNewPost( page );
		const { stationId } = await editorStation( page, ALWAYS_STATION );
		const block = await insertWithPreview( page, PROGRAMS_LIST, {
			stationId,
		} );
		await expectProgramsListOnAir( block );
	} );

	test( 'programs-list previews the panel options', async ( { page } ) => {
		await openNewPost( page );
		const { stationId } = await editorStation( page, SCHEDULED_STATION );
		const block = await insertWithPreview( page, PROGRAMS_LIST, {
			stationId,
			style: PANEL_STYLE,
		} );
		await expect( block.locator( 'article' ) ).toHaveCount(
			LETTERS.length
		);
		await expectProgramsListPanelOptions( block );
	} );
} );

/**
 * Spec 0044, A3 and A4: the color of the «On Air» chip, chosen in the color
 * panel of the block (ADR 0113). Without one, the chip keeps its red.
 */
test.describe( 'blocks: On Air color', () => {
	const RED = 'rgb(244, 67, 54)';

	/**
	 * The text, border and dot colors of a chip.
	 *
	 * @param chip The chip.
	 */
	function chipColors( chip: ReturnType< Page[ 'locator' ] > ) {
		return chip.evaluate( ( element ) => {
			const style = getComputedStyle( element );
			return [
				style.color,
				style.borderTopColor,
				getComputedStyle( element, '::before' ).backgroundColor,
			];
		} );
	}

	/**
	 * A hex color as the browser computes it.
	 *
	 * @param hex Color such as '#00e5ff' or '#0ef'.
	 */
	function rgb( hex: string ) {
		const full =
			hex.length === 4
				? hex.replace( /^#(.)(.)(.)$/, '#$1$1$2$2$3$3' )
				: hex.slice( 0, 7 );
		const [ r, g, b ] = [ 1, 3, 5 ].map( ( i ) =>
			parseInt( full.slice( i, i + 2 ), 16 )
		);
		return `rgb(${ r }, ${ g }, ${ b })`;
	}

	test( 'now-playing paints its chip with the chosen color', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'blocks-on-air-color' ] );
		const chip = page.locator( '.wp-block-radplapag-now-playing__chip' );
		await expect( chip ).toBeVisible();
		expect( await chipColors( chip ) ).toEqual( [
			'rgb(0, 229, 255)',
			'rgb(0, 229, 255)',
			'rgb(0, 229, 255)',
		] );
	} );

	test( 'schedule and programs-list paint their chips with the chosen color', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'blocks-on-air-color-themed' ] );
		for ( const slug of [ 'schedule', 'programs-list' ] ) {
			const chip = page
				.locator( `.wp-block-radplapag-${ slug }__chip` )
				.first();
			await expect( chip ).toBeVisible();
			expect( await chipColors( chip ) ).toEqual( [
				'rgb(183, 28, 28)',
				'rgb(183, 28, 28)',
				'rgb(183, 28, 28)',
			] );
		}
	} );

	test( 'the four blocks paint their chips with colors in any format', async ( {
		page,
	} ) => {
		await page.goto( readSeed().urls[ 'blocks-color-formats' ] );
		for ( const [ slug, color ] of [
			[ 'player', 'rgba(0, 229, 255, 0.75)' ],
			[ 'now-playing', 'rgb(0, 128, 0)' ],
			[ 'schedule', 'rgb(0, 128, 0)' ],
			[ 'programs-list', 'rgb(0, 0, 128)' ],
		] ) {
			const chip = page
				.locator( `.wp-block-radplapag-${ slug }__chip` )
				.first();
			await expect( chip ).toBeVisible();
			expect( await chipColors( chip ), slug ).toEqual( [
				color,
				color,
				color,
			] );
		}
	} );

	test.describe( 'in the editor', () => {
		test.use( { storageState: ADMIN_STATE } );

		test( 'previews a chip color with alpha', async ( { page } ) => {
			await openNewPost( page );
			const { stationId } = await editorStation( page, ALWAYS_STATION );
			const block = await insertWithPreview( page, 'radplapag/player', {
				stationId,
			} );
			const chip = block.locator( '.wp-block-radplapag-player__chip' );
			await expect( chip ).toBeVisible();
			const clientId = ( await block.getAttribute( 'data-block' ) )!;

			// The color picker of WP 6.6 has no alpha: the attribute is set as
			// the panel saves a palette color with one.
			await page.evaluate(
				( id ) =>
					// @ts-expect-error -- wp is the editor global.
					window.wp.data
						.dispatch( 'core/block-editor' )
						.updateBlockAttributes( id, {
							onAirColor: '#00e5ffbf',
						} ),
				clientId
			);
			await expect(
				block.locator( '.wp-block-radplapag-player' )
			).toHaveAttribute(
				'style',
				/--radplapag-player-on-air:#00e5ffbf/i
			);
			await expect( chip ).toHaveCSS(
				'color',
				'rgba(0, 229, 255, 0.75)'
			);
		} );

		for ( const [ blockName, station ] of [
			[ 'radplapag/player', ALWAYS_STATION ],
			[ 'radplapag/now-playing', ROTATION_STATION ],
			[ 'radplapag/schedule', ALWAYS_STATION ],
			[ 'radplapag/programs-list', ALWAYS_STATION ],
		] as const ) {
			const slug = blockName.replace( 'radplapag/', '' );

			test( `${ slug } offers On Air in the color panel and previews it`, async ( {
				page,
			} ) => {
				await openNewPost( page );
				const { stationId } = await editorStation( page, station );
				const block = await insertWithPreview( page, blockName, {
					stationId,
				} );
				const chip = block
					.locator( `.wp-block-radplapag-${ slug }__chip` )
					.first();
				await expect( chip ).toBeVisible();
				expect( await chipColors( chip ) ).toEqual( [ RED, RED, RED ] );

				const clientId = ( await block.getAttribute( 'data-block' ) )!;
				const { inspector } = await inspectBlock( page, clientId );
				const styles = page.getByRole( 'tab', { name: 'Styles' } );
				if ( await styles.count() ) {
					await styles.click();
				}
				const onAir = inspector.getByRole( 'button', {
					name: 'On Air',
					exact: true,
				} );
				await expect( onAir ).toBeVisible();

				const chosen = page.waitForResponse( ( response ) =>
					decodeURIComponent( response.url() ).includes(
						'attributes[onAirColor]=#'
					)
				);
				await onAir.click();
				await page
					.locator( '.components-circular-option-picker__option' )
					.first()
					.click();
				await chosen;
				const onAirColor = await page.evaluate(
					( id ) =>
						// @ts-expect-error -- wp is the editor global.
						window.wp.data
							.select( 'core/block-editor' )
							.getBlockAttributes( id ).onAirColor as string,
					clientId
				);
				expect( onAirColor ).toMatch( /^#[0-9a-fA-F]{3,8}$/ );
				await expect(
					block.locator( `.wp-block-radplapag-${ slug }` )
				).toHaveAttribute(
					'style',
					new RegExp(
						`--radplapag-${ slug }-on-air:${ onAirColor }`,
						'i'
					)
				);
				const color = rgb( onAirColor );
				await expect( chip ).toHaveCSS( 'color', color );
				expect( await chipColors( chip ) ).toEqual( [
					color,
					color,
					color,
				] );

				// Clearing it goes back to the red.
				const cleared = page.waitForResponse( ( response ) => {
					const url = decodeURIComponent( response.url() );
					return (
						url.includes( `/block-renderer/${ blockName }?` ) &&
						! url.includes( 'attributes[onAirColor]=#' )
					);
				} );
				await page
					.locator( '.components-popover' )
					.getByRole( 'button', { name: 'Clear', exact: true } )
					.click();
				await cleared;
				await expect( chip ).toHaveCSS( 'color', RED );
				expect( await chipColors( chip ) ).toEqual( [ RED, RED, RED ] );
			} );
		}
	} );

	/**
	 * Spec 0044, A5: the warnings of the color panel, against the background
	 * the canvas paints behind the card. Not ContrastChecker: its advice points
	 * to the Text color, which changes neither the chip nor the button.
	 */
	test.describe( 'contrast warnings in the editor', () => {
		test.use( { storageState: ADMIN_STATE } );

		const CHIP_WARNING =
			'This color combination may make the On Air label hard to read. Try using a different On Air or background color.';
		const BUTTON_WARNING =
			'This color combination may make the Play button hard to see. Try using a different Accent or background color.';

		/**
		 * Inserts a block, shows its color panel and gives a function that
		 * changes its attributes.
		 *
		 * @param page      Editor page.
		 * @param blockName Block name.
		 * @param station   Station title.
		 */
		async function colorPanelOf(
			page: Page,
			blockName: string,
			station: string
		) {
			await openNewPost( page );
			const { stationId } = await editorStation( page, station );
			const block = await insertWithPreview( page, blockName, {
				stationId,
			} );
			const clientId = ( await block.getAttribute( 'data-block' ) )!;
			const { inspector } = await inspectBlock( page, clientId );
			const styles = page.getByRole( 'tab', { name: 'Styles' } );
			if ( await styles.count() ) {
				await styles.click();
			}
			// The warnings follow the canvas: the expectations wait for the block
			// colors and for the accent of the new preview, so the request needs
			// no wait of its own (WP 6.6 may skip it for a preview it has).
			const update = async ( attributes: Record< string, unknown > ) => {
				await page.evaluate(
					( [ id, attrs ] ) =>
						// @ts-expect-error -- wp is the editor global.
						window.wp.data
							.dispatch( 'core/block-editor' )
							.updateBlockAttributes( id, attrs ),
					[ clientId, attributes ] as const
				);
			};
			return {
				update,
				chipWarning: inspector.getByText( CHIP_WARNING, {
					exact: true,
				} ),
				buttonWarning: inspector.getByText( BUTTON_WARNING, {
					exact: true,
				} ),
			};
		}

		test( 'the player warns about a chosen chip color and an accent close to the background', async ( {
			page,
		} ) => {
			const { update, chipWarning, buttonWarning } = await colorPanelOf(
				page,
				'radplapag/player',
				ALWAYS_STATION
			);
			// The red by default is not checked (AX7); the white accent of the
			// neutral color scheme vanishes on the light background of the theme.
			await expect(
				page.getByRole( 'button', { name: 'On Air', exact: true } )
			).toBeVisible();
			await expect( buttonWarning ).toBeVisible();
			await expect( chipWarning ).toBeHidden();

			// A light chip and a light accent on white.
			await update( {
				style: { color: { background: '#ffffff' } },
				onAirColor: '#ffcdd2',
				accentColor: '#90caf9',
			} );
			await expect( chipWarning ).toBeVisible();
			await expect( buttonWarning ).toBeVisible();

			await update( { onAirColor: '#b71c1c', accentColor: '#1565c0' } );
			await expect( chipWarning ).toBeHidden();
			await expect( buttonWarning ).toBeHidden();

			// A dark accent takes the white icon: no warning (ADR 0114).
			await update( { accentColor: '#1a237e' } );
			await expect( buttonWarning ).toBeHidden();

			// The white accent on the white of the background.
			await update( { accentColor: '#ffffff' } );
			await expect( buttonWarning ).toBeVisible();
		} );

		for ( const blockName of [
			'radplapag/schedule',
			'radplapag/programs-list',
		] ) {
			const slug = blockName.replace( 'radplapag/', '' );

			test( `${ slug } warns about a chosen chip color on the background of the theme`, async ( {
				page,
			} ) => {
				const { update, chipWarning } = await colorPanelOf(
					page,
					blockName,
					ALWAYS_STATION
				);
				await expect(
					page.getByRole( 'button', { name: 'On Air', exact: true } )
				).toBeVisible();
				// The red of the default warns nowhere: it is AX7, the same on every
				// site with a light theme (ADR 0113).
				await expect( chipWarning ).toBeHidden();

				// A light color chosen on the light theme.
				await update( { onAirColor: '#ffcdd2' } );
				await expect( chipWarning ).toBeVisible();
				await update( { onAirColor: '#b71c1c' } );
				await expect( chipWarning ).toBeHidden();

				// The light color passes on a dark background chosen in the panel.
				await update( { onAirColor: '#ffcdd2' } );
				await expect( chipWarning ).toBeVisible();
				await update( { style: { color: { background: '#121212' } } } );
				await expect( chipWarning ).toBeHidden();
			} );
		}

		test( 'warns about colors in other formats that the browser resolves', async ( {
			page,
			browserName,
		} ) => {
			// The probe of the panel is checked once; the unit tests cover the rest.
			test.skip( browserName !== 'chromium', 'Chromium only' );
			const { update, chipWarning, buttonWarning } = await colorPanelOf(
				page,
				'radplapag/player',
				ALWAYS_STATION
			);
			// The white accent of the neutral color scheme, as the preview gives it.
			await expect( buttonWarning ).toBeVisible();
			const card = page
				.frameLocator( 'iframe[name="editor-canvas"]' )
				.locator( '[style*="--radplapag-player-accent"]' );
			// The first change after the insert may not refresh the preview on
			// WP 6.6, so the background goes first and the colors wait for it.
			await update( { style: { color: { background: '#ffffff' } } } );
			await update( { onAirColor: '#b71c1c', accentColor: '#1565c0' } );
			await expect( card ).toHaveAttribute( 'style', /accent:#1565c0/ );
			await expect( chipWarning ).toBeHidden();
			await expect( buttonWarning ).toBeHidden();

			// Light colors on white in hsl(), a name and eight digits.
			await update( {
				onAirColor: 'hsl(354 100% 90%)',
				accentColor: 'lightblue',
			} );
			await expect( chipWarning ).toBeVisible();
			await expect( buttonWarning ).toBeVisible();
			await update( {
				onAirColor: 'rgb(183 28 28)',
				accentColor: '#1565c0',
			} );
			await expect( chipWarning ).toBeHidden();
			await update( { onAirColor: '#ffcdd2ff' } );
			await expect( chipWarning ).toBeVisible();
		} );

		test( 'now-playing warns about a chosen chip color on the background of the theme', async ( {
			page,
		} ) => {
			const { update, chipWarning } = await colorPanelOf(
				page,
				'radplapag/now-playing',
				ROTATION_STATION
			);
			await expect(
				page.getByRole( 'button', { name: 'On Air', exact: true } )
			).toBeVisible();
			await expect( chipWarning ).toBeHidden();

			// The card takes the background of the theme, light in the default
			// themes: the default red does not warn, only a chosen color does,
			// as in schedule and programs-list (ADR 0114).
			await update( { style: { color: { text: '#1a1a1a' } } } );
			await expect( chipWarning ).toBeHidden();

			await update( { onAirColor: '#ffcdd2' } );
			await expect( chipWarning ).toBeVisible();
			await update( { onAirColor: '#b71c1c' } );
			await expect( chipWarning ).toBeHidden();
		} );
	} );
} );
