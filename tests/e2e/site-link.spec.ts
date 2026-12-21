import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { readSeed } from './seed';
import { startPlayback } from './support/player';

/**
 * Spec 0033 (A9 and A11): the station seeded with radplapag_station_show_site_link
 * shows an ArrowBack link at the start of the header that opens the site home
 * page in a new tab, so the stream keeps playing; a station without it has no
 * link (ADR 0085). axe on this page is in a11y.spec.ts ("player · site link").
 */

// A browser timezone other than the station's, so the station clock shows too.
test.use( { timezoneId: 'UTC' } );

const VIEWPORTS = [
	{ width: 1280, height: 720 },
	{ width: 390, height: 844 },
	{ width: 844, height: 390 },
];

/**
 * The site link of the player, by the start of its name.
 *
 * @param page Player page.
 */
const siteLink = ( page: Page ) =>
	page.getByRole( 'banner' ).getByRole( 'link', { name: /^Go to / } );

/**
 * Opens the site link station.
 *
 * @param page Player page.
 */
async function openPlayer( page: Page ) {
	await page.goto( readSeed().urls[ 'site-link' ] );
	await expect( page.getByRole( 'button', { name: 'Play' } ) ).toBeVisible();
}

/**
 * The bounding box of a visible element.
 *
 * @param locator Element.
 */
async function boxOf( locator: Locator ) {
	const box = await locator.boundingBox();
	expect( box ).not.toBeNull();
	return box!;
}

/**
 * Whether two boxes overlap.
 *
 * @param a        First box.
 * @param a.x
 * @param a.y
 * @param a.width
 * @param a.height
 * @param b        Second box.
 * @param b.x
 * @param b.y
 * @param b.width
 * @param b.height
 */
function overlaps(
	a: { x: number; y: number; width: number; height: number },
	b: { x: number; y: number; width: number; height: number }
) {
	return (
		a.x < b.x + b.width &&
		b.x < a.x + a.width &&
		a.y < b.y + b.height &&
		b.y < a.y + a.height
	);
}

for ( const viewport of VIEWPORTS ) {
	test( `puts the link at the top left, apart from the clock and the station info, at ${ viewport.width } × ${ viewport.height }`, async ( {
		page,
	} ) => {
		await page.setViewportSize( viewport );
		await openPlayer( page );

		const link = await boxOf( siteLink( page ) );
		const clock = await boxOf(
			page.getByRole( 'banner' ).locator( '.MuiPaper-root' )
		);
		const name = await boxOf(
			page.getByRole( 'heading', { level: 1, name: 'E2E Site Link' } )
		);
		const logo = await boxOf( page.getByRole( 'img', { name: /logo/ } ) );

		expect( link.x ).toBeLessThanOrEqual( 24 );
		expect( link.y ).toBeLessThanOrEqual( 32 );
		// At least 24 × 24 px to tap (WCAG 2.5.8).
		expect( link.width ).toBeGreaterThanOrEqual( 24 );
		expect( link.height ).toBeGreaterThanOrEqual( 24 );
		expect( clock.x ).toBeGreaterThan( link.x + link.width );
		for ( const other of [ clock, name, logo ] ) {
			expect( overlaps( link, other ) ).toBe( false );
		}
		await expect( page.locator( 'html' ) ).toHaveJSProperty(
			'scrollWidth',
			viewport.width
		);
	} );
}

test( 'opens the home page in a new tab and the stream keeps playing', async ( {
	page,
	context,
} ) => {
	await openPlayer( page );
	const config = await page.evaluate(
		() =>
			(
				window as unknown as {
					RADPLAPAG_CONFIG: {
						siteLink: { url: string };
					};
				}
			 ).RADPLAPAG_CONFIG.siteLink
	);
	const link = siteLink( page );
	await expect( link ).toHaveAccessibleName(
		'Go to website (opens in a new tab)'
	);
	await expect( link ).toHaveAttribute( 'href', config.url );
	await expect( link ).toHaveAttribute( 'target', '_blank' );
	await expect( link ).toHaveAttribute( 'rel', 'noopener' );
	await startPlayback( page );

	const [ home ] = await Promise.all( [
		context.waitForEvent( 'page' ),
		link.click(),
	] );
	await home.waitForLoadState();

	expect( home.url() ).toBe( config.url );
	await expect( page.getByRole( 'button', { name: 'Pause' } ) ).toBeVisible();
	expect(
		await page.evaluate( () => document.querySelector( 'audio' )!.paused )
	).toBe( false );
	await home.close();
} );

test( 'shows the tooltip without the new tab and keeps its color on hover', async ( {
	page,
} ) => {
	await openPlayer( page );
	const link = siteLink( page );
	const color = () =>
		link
			.locator( 'svg' )
			.evaluate( ( svg ) => getComputedStyle( svg ).color );
	const resting = await color();

	await link.hover();

	await expect( page.getByRole( 'tooltip' ) ).toHaveText( 'Go to website' );
	// index.css colors a:hover; the icon keeps its contrast over the background.
	expect( await color() ).toBe( resting );
} );

test( 'shows the focus ring on the link only with the keyboard (K133)', async ( {
	page,
	browserName,
} ) => {
	await openPlayer( page );
	const link = siteLink( page );
	const outline = () =>
		link.evaluate(
			( element ) => getComputedStyle( element ).outlineStyle
		);

	// The link is the first stop of the page. WebKit only tabs to links with
	// Alt (Safari default).
	const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
	await page.keyboard.press( tab );
	await expect( link ).toBeFocused();
	expect( await outline() ).not.toBe( 'none' );
	await expect( page.getByRole( 'tooltip' ) ).toBeVisible();
	await page.keyboard.press( 'Escape' );
	await expect( page.getByRole( 'tooltip' ) ).toBeHidden();

	// A click, with the new tab cancelled, gives no ring. On a fresh page: after
	// a keyboard focus the ring would carry over. WebKit does not focus links on
	// click (Safari default), so only Chromium checks the focus itself.
	await openPlayer( page );
	await link.evaluate( ( element ) =>
		element.addEventListener( 'click', ( event ) => event.preventDefault() )
	);
	await link.click();
	if ( browserName === 'chromium' ) {
		await expect( link ).toBeFocused();
	}
	expect( await outline() ).toBe( 'none' );
} );

test( 'puts the link at the right and turns the arrow in RTL (A9)', async ( {
	page,
} ) => {
	await openPlayer( page );
	await page.evaluate( () => {
		document.documentElement.dir = 'rtl';
	} );

	const viewport = page.viewportSize()!;
	const link = await boxOf( siteLink( page ) );
	const clock = await boxOf(
		page.getByRole( 'banner' ).locator( '.MuiPaper-root' )
	);
	expect( link.x + link.width ).toBeGreaterThanOrEqual( viewport.width - 24 );
	expect( clock.x + clock.width ).toBeLessThan( link.x );
	expect(
		await siteLink( page )
			.locator( 'svg' )
			.evaluate( ( svg ) => getComputedStyle( svg ).transform )
	).toBe( 'matrix(-1, 0, 0, 1, 0, 0)' );
} );

test( 'shows no link on a station without the checkbox', async ( { page } ) => {
	await page.goto( readSeed().urls.mp3 );
	await expect( page.getByRole( 'button', { name: 'Play' } ) ).toBeVisible();

	await expect( page.getByRole( 'link', { name: /^Go to / } ) ).toHaveCount(
		0
	);
	expect(
		await page.evaluate(
			() =>
				(
					window as unknown as {
						RADPLAPAG_CONFIG: { siteLink: null };
					}
				 ).RADPLAPAG_CONFIG.siteLink
		)
	).toBeNull();
} );
