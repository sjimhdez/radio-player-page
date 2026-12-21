<?php
/**
 * Integration tests for the What's New page (ADR 0115).
 *
 * @package radio-player-page
 */

namespace RadioPlayerPage\Tests\Integration\Admin;

use DOMDocument;
use DOMXPath;
use WP_UnitTestCase;

/**
 * The page's markup, its data and the release guard: the first version is never older
 * than the plugin's minor version.
 */
final class WhatsNewPageTest extends WP_UnitTestCase {

	/**
	 * Changelog the page links to.
	 */
	const CHANGELOG = 'https://wordpress.org/plugins/radio-player-page/#developers';

	/**
	 * Values of the menu globals before the test.
	 *
	 * @var array<string, mixed>
	 */
	private $globals = array();

	/**
	 * Logs in an administrator and starts with empty menu registries.
	 */
	public function set_up() {
		parent::set_up();

		require_once ABSPATH . 'wp-admin/includes/plugin.php';

		foreach ( array( 'menu', 'submenu', '_registered_pages' ) as $name ) {
			$this->globals[ $name ] = isset( $GLOBALS[ $name ] ) ? $GLOBALS[ $name ] : null;
			$GLOBALS[ $name ]       = array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited, WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound -- Restored in tear_down().
		}
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
	}

	/**
	 * Restores the menu globals.
	 */
	public function tear_down() {
		foreach ( $this->globals as $name => $value ) {
			$GLOBALS[ $name ] = $value; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited, WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound -- Restored as it was.
		}
		parent::tear_down();
	}

	/**
	 * The page as printed, parsed.
	 *
	 * @return DOMXPath
	 */
	private static function page() {
		ob_start();
		radplapag_render_whats_new_page();
		$html = (string) ob_get_clean();

		$dom = new DOMDocument();
		$dom->loadHTML( '<?xml encoding="utf-8"?>' . $html, LIBXML_NOERROR );

		return new DOMXPath( $dom );
	}

	/**
	 * Text of each node of an XPath query.
	 *
	 * @param DOMXPath $xpath Page.
	 * @param string   $query XPath query.
	 * @return list<string>
	 */
	private static function texts( DOMXPath $xpath, $query ) {
		$texts = array();
		foreach ( $xpath->query( $query ) as $node ) {
			$texts[] = trim( (string) $node->textContent ); // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- DOMNode property.
		}

		return $texts;
	}

	/**
	 * A wrap with the h1, one section per version (h2 with the version, then its list)
	 * in the order of the data, and the changelog link.
	 */
	public function test_page_lists_each_version_with_its_news() {
		$xpath = self::page();
		$news  = radplapag_get_whats_new();

		$this->assertSame( array( 'What’s New' ), self::texts( $xpath, '//div[@class="wrap"]/h1' ) );

		$headings = self::texts( $xpath, '//div[@class="wrap"]/section/h2' );
		$this->assertCount( count( $news ), $headings );
		foreach ( array_keys( $news ) as $i => $version ) {
			$this->assertStringContainsString( (string) $version, $headings[ $i ] );

			$items = self::texts( $xpath, '//div[@class="wrap"]/section[' . ( $i + 1 ) . ']/ul/li/strong' );
			$this->assertSame( wp_list_pluck( $news[ $version ], 'title' ), $items, (string) $version );
		}

		$links = $xpath->query( '//div[@class="wrap"]//a[@href="' . self::CHANGELOG . '"]' );
		$this->assertSame( 1, $links->length );
		$link = $links->item( 0 );
		$this->assertSame( '_blank', $link->getAttribute( 'target' ) );
		$this->assertSame( 'noopener noreferrer', $link->getAttribute( 'rel' ) );
		$this->assertSame(
			array( '(opens in a new tab)' ),
			self::texts( $xpath, '//a[@href="' . self::CHANGELOG . '"]/span[@class="screen-reader-text"]' )
		);
	}

	/**
	 * A translation with markup is printed as text.
	 */
	public function test_page_escapes_the_translations() {
		$news  = radplapag_get_whats_new();
		$title = reset( $news )[0]['title'];
		$evil  = static function ( $translation, $text ) use ( $title ) {
			return $text === $title ? '<script>alert(1)</script>' : $translation;
		};
		add_filter( 'gettext', $evil, 10, 2 );

		ob_start();
		radplapag_render_whats_new_page();
		$html = (string) ob_get_clean();
		remove_filter( 'gettext', $evil, 10 );

		$this->assertStringNotContainsString( '<script>', $html );
		$this->assertStringContainsString( '&lt;script&gt;alert(1)&lt;/script&gt;', $html );
	}

	/**
	 * Without manage_options the page is not registered for the user.
	 */
	public function test_page_needs_manage_options() {
		radplapag_admin_menu();
		radplapag_add_whats_new_page();
		$hookname = get_plugin_page_hookname( 'radplapag-whats-new', 'radplapag' );
		$this->assertArrayHasKey( $hookname, $GLOBALS['_registered_pages'] );

		unset( $GLOBALS['_registered_pages'][ $hookname ] );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		radplapag_admin_menu();
		radplapag_add_whats_new_page();
		$this->assertArrayNotHasKey( $hookname, $GLOBALS['_registered_pages'] );
	}

	/**
	 * Two minor versions, newest first, each with 3 to 5 news with a title and a text.
	 */
	public function test_news_has_two_minor_versions_with_three_to_five_items() {
		$news     = radplapag_get_whats_new();
		$versions = array_map( 'strval', array_keys( $news ) );

		$this->assertCount( 2, $versions );
		$this->assertMatchesRegularExpression( '/^\d+\.\d+$/', $versions[0] );
		$this->assertMatchesRegularExpression( '/^\d+\.\d+$/', $versions[1] );
		$this->assertTrue( version_compare( $versions[0], $versions[1], '>' ), implode( ' > ', $versions ) );

		foreach ( $news as $version => $items ) {
			$this->assertGreaterThanOrEqual( 3, count( $items ), (string) $version );
			$this->assertLessThanOrEqual( 5, count( $items ), (string) $version );
			foreach ( $items as $item ) {
				$this->assertSame( array( 'title', 'text' ), array_keys( $item ) );
				$this->assertNotSame( '', trim( $item['title'] ) );
				$this->assertNotSame( '', trim( $item['text'] ) );
			}
		}
	}

	/**
	 * Release guard: the first version is at least the plugin's minor version, so a new
	 * minor cannot ship without its news.
	 */
	public function test_news_starts_at_the_plugin_minor_version_or_later() {
		$news  = radplapag_get_whats_new();
		$first = (string) array_key_first( $news );
		$minor = implode( '.', array_slice( explode( '.', RADPLAPAG_VERSION ), 0, 2 ) );

		$this->assertTrue(
			version_compare( $first, $minor, '>=' ),
			"radplapag_get_whats_new() starts at $first, older than $minor: add the news of $minor (skill release, §1.3, \"Novedades\"; ADR 0115)."
		);
	}
}
