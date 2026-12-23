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
	 * WordPress.org profile the signature links to.
	 */
	const PROFILE = 'https://profiles.wordpress.org/sjimhdez/';

	/**
	 * Markup the author note may carry (ADR 0122).
	 */
	const NOTE_HTML = array(
		'a'      => array(
			'href'   => true,
			'target' => true,
			'rel'    => true,
		),
		'strong' => array(),
		'span'   => array( 'class' => true ),
	);

	/**
	 * Values of the menu globals before the test.
	 *
	 * @var array<string, mixed>
	 */
	private $globals = array();

	/**
	 * Logs in an administrator and starts with empty menu and style registries (null
	 * makes wp_styles() build a new one).
	 */
	public function set_up() {
		parent::set_up();

		require_once ABSPATH . 'wp-admin/includes/plugin.php';

		foreach ( array( 'menu', 'submenu', '_registered_pages', 'wp_styles' ) as $name ) {
			$this->globals[ $name ] = isset( $GLOBALS[ $name ] ) ? $GLOBALS[ $name ] : null;
			$GLOBALS[ $name ]       = 'wp_styles' === $name ? null : array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited, WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound -- Restored in tear_down().
		}
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
	}

	/**
	 * Restores the menu and style globals and leaves the admin screens.
	 */
	public function tear_down() {
		set_current_screen( 'front' );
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

		return self::parse( (string) ob_get_clean() );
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
	 * Parses printed HTML.
	 *
	 * @param string $html HTML.
	 * @return DOMXPath
	 */
	private static function parse( $html ) {
		$dom = new DOMDocument();
		$dom->loadHTML( '<?xml encoding="utf-8"?>' . $html, LIBXML_NOERROR );

		return new DOMXPath( $dom );
	}

	/**
	 * What radplapag_render_whats_new_coming() prints for a list.
	 *
	 * @param array<int, string> $items Coming items.
	 * @return string
	 */
	private static function coming( array $items ) {
		ob_start();
		radplapag_render_whats_new_coming( $items );

		return (string) ob_get_clean();
	}

	/**
	 * A wrap with the h1, a row with the news (one card per version, in the order of the
	 * data), the author note and Coming, and nothing after the row (ADR 0122).
	 */
	public function test_page_lists_each_version_with_its_news() {
		$xpath = self::page();
		$news  = radplapag_get_whats_new();
		$wrap  = '//div[@class="wrap radplapag-whats-new"]';

		$this->assertSame( array( 'What’s New in Radio Player Page' ), self::texts( $xpath, $wrap . '/h1' ) );

		$children = array();
		foreach ( $xpath->query( $wrap . '/*' ) as $node ) {
			$children[] = $node->nodeName . '.' . $node->getAttribute( 'class' ); // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- DOMNode property.
		}
		$this->assertSame(
			array( 'h1.', 'div.radplapag-whats-new__columns' ),
			$children
		);

		$cards    = $wrap . '/div[@class="radplapag-whats-new__columns"]/div[@class="radplapag-whats-new__news"]/section';
		$headings = self::texts( $xpath, $cards . '/h2' );
		$this->assertCount( count( $news ), $headings );
		foreach ( array_keys( $news ) as $i => $version ) {
			$this->assertStringContainsString( (string) $version, $headings[ $i ] );

			$items = self::texts( $xpath, $cards . '[' . ( $i + 1 ) . ']/ul[@class="ul-disc"]/li/strong' );
			$this->assertSame( wp_list_pluck( $news[ $version ], 'title' ), $items, (string) $version );
		}

		$columns = array();
		foreach ( $xpath->query( $wrap . '/div[@class="radplapag-whats-new__columns"]/*' ) as $node ) {
			$columns[] = $node->nodeName . '.' . $node->getAttribute( 'class' ); // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- DOMNode property.
		}
		$this->assertSame(
			array( 'div.radplapag-whats-new__news', 'section.card radplapag-whats-new__note', 'section.card radplapag-whats-new__coming' ),
			$columns
		);

		$coming = $wrap . '/div[@class="radplapag-whats-new__columns"]/section[@class="card radplapag-whats-new__coming"]';
		$this->assertSame( 1, $xpath->query( $coming . '/h2' )->length );
		$this->assertSame( radplapag_get_whats_coming(), self::texts( $xpath, $coming . '/ul/li' ) );

		$this->assertSame( 0, $xpath->query( '//a[@href="' . self::CHANGELOG . '"]' )->length );
	}

	/**
	 * The h2 of the installed minor version, and only that one, carries the green check,
	 * hidden from screen readers, and "Installed" for them (ADR 0122).
	 */
	public function test_installed_version_has_the_check() {
		$xpath    = self::page();
		$minor    = implode( '.', array_slice( explode( '.', RADPLAPAG_VERSION ), 0, 2 ) );
		$headings = $xpath->query( '//div[@class="radplapag-whats-new__news"]/section/h2' );
		$versions = array_map( 'strval', array_keys( radplapag_get_whats_new() ) );

		$this->assertContains( $minor, $versions );
		foreach ( $versions as $i => $version ) {
			$h2    = $headings->item( $i );
			$check = $xpath->query( 'span[@class="dashicons dashicons-yes-alt"][@aria-hidden="true"]', $h2 );
			$label = $xpath->query( 'span[@class="screen-reader-text"]', $h2 );
			if ( $version === $minor ) {
				$this->assertSame( 'radplapag-whats-new__installed', $h2->getAttribute( 'class' ) );
				$this->assertSame( 1, $check->length );
				$this->assertSame( 1, $label->length );
				$this->assertSame( 'Installed', trim( (string) $label->item( 0 )->textContent ) ); // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- DOMNode property.
			} else {
				$this->assertSame( '', $h2->getAttribute( 'class' ), $version );
				$this->assertSame( 0, $check->length + $label->length, $version );
			}
		}
	}

	/**
	 * The author note: its heading, its paragraphs and the signature as in the support
	 * forum, without the Plugin Author label (ADR 0125): the linked name, the username and the role.
	 */
	public function test_page_shows_the_author_note() {
		$xpath = self::page();
		$note  = '//div[@class="radplapag-whats-new__columns"]/section[@class="card radplapag-whats-new__note"]';

		$this->assertSame( 1, $xpath->query( $note . '/h2' )->length );

		$paragraphs = self::texts( $xpath, $note . '/p[not(@class)]' );
		$expected   = array_map(
			static function ( $paragraph ) {
				return trim( wp_strip_all_tags( $paragraph ) );
			},
			radplapag_get_author_note()
		);
		$this->assertSame( $expected, $paragraphs );

		$signature = $note . '/p[@class="radplapag-whats-new__signature"]';
		$this->assertSame( 0, $xpath->query( $signature . '/span[@class="radplapag-whats-new__badge"]' )->length );
		$links = $xpath->query( $signature . '/a[@href="' . self::PROFILE . '"]' );
		$this->assertSame( 1, $links->length );
		$this->assertSame( '_blank', $links->item( 0 )->getAttribute( 'target' ) );
		$this->assertSame( 'noopener noreferrer', $links->item( 0 )->getAttribute( 'rel' ) );
		$this->assertSame( array( 'Santiago Jiménez H. (opens in a new tab)' ), self::texts( $xpath, $signature . '/a' ) );
		$this->assertSame( array( '(@sjimhdez)', 'Author of Radio Player Page' ), self::texts( $xpath, $signature . '/span[@class="description"]' ) );
		// Latin name and username keep their order in RTL (ADR 0124).
		$this->assertSame( array( 'Santiago Jiménez H.', '(@sjimhdez)' ), self::texts( $xpath, $signature . '//bdi' ) );
	}

	/**
	 * A translation of the note keeps only strong and links with an href.
	 */
	public function test_author_note_is_filtered() {
		$first = radplapag_get_author_note()[0];
		$evil  = static function ( $translation, $text ) {
			return 0 === strpos( $text, 'Looking ahead to' ) ? '<script>alert(1)</script><a href="%s" target="_blank" rel="noopener noreferrer" onclick="x()">ok<span class="screen-reader-text" style="x"> hidden</span></a><img src="x">' : $translation;
		};
		add_filter( 'gettext', $evil, 10, 2 );

		ob_start();
		radplapag_render_whats_new_page();
		$html = (string) ob_get_clean();
		remove_filter( 'gettext', $evil, 10 );

		$this->assertNotSame( '', $first );
		$this->assertStringNotContainsString( '<script>', $html );
		$this->assertStringNotContainsString( 'onclick', $html );
		$this->assertStringNotContainsString( '<img', $html );
		$links = self::parse( $html )->query( '//section[@class="card radplapag-whats-new__note"]/p/a[starts-with(., "ok")]' );
		$this->assertSame( 1, $links->length );
		$this->assertSame( '_blank', $links->item( 0 )->getAttribute( 'target' ) );
		$this->assertSame( 'noopener noreferrer', $links->item( 0 )->getAttribute( 'rel' ) );
		$this->assertSame( 'ok hidden', $links->item( 0 )->textContent ); // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- DOMNode property.
		$this->assertStringNotContainsString( 'style=', $html );
	}

	/**
	 * Headings go h1, then h2, and h3 only under an h2: no level is skipped.
	 */
	public function test_page_headings_do_not_skip_levels() {
		$xpath = self::page();
		$last  = 0;
		foreach ( $xpath->query( '//h1|//h2|//h3|//h4|//h5|//h6' ) as $heading ) {
			$level = (int) substr( $heading->nodeName, 1 ); // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- DOMNode property.
			$this->assertLessThanOrEqual( $last + 1, $level, trim( (string) $heading->textContent ) ); // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- DOMNode property.
			$last = $level;
		}
		$this->assertSame( 1, $xpath->query( '//h1' )->length );
	}

	/**
	 * Coming: a card with its heading and the items in a bulleted list of core; with no
	 * items, nothing at all (ADR 0122).
	 */
	public function test_coming_prints_its_items_or_nothing() {
		$this->assertSame( '', trim( self::coming( array() ) ) );

		$xpath = self::parse( self::coming( array( 'First', 'Second' ) ) );
		$card  = '/html/body/section[@class="card radplapag-whats-new__coming"]';

		$this->assertSame( 1, $xpath->query( $card . '/h2' )->length );
		$this->assertSame( 0, $xpath->query( $card . '/p' )->length );
		$this->assertSame( array( 'First', 'Second' ), self::texts( $xpath, $card . '/ul[@class="ul-disc"]/li' ) );
		$this->assertSame( 0, $xpath->query( $card . '/ul/li/*' )->length );
	}

	/**
	 * A translation with markup is printed as text in the news and in Coming.
	 */
	public function test_page_escapes_the_translations() {
		$news    = radplapag_get_whats_new();
		$targets = array(
			reset( $news )[0]['title'],
		);
		$coming  = radplapag_get_whats_coming();
		if ( $coming ) {
			$targets[] = $coming[0];
		}
		$evil = static function ( $translation, $text ) use ( $targets ) {
			return in_array( $text, $targets, true ) ? '<script>alert(1)</script>' : $translation;
		};
		add_filter( 'gettext', $evil, 10, 2 );

		ob_start();
		radplapag_render_whats_new_page();
		$html = (string) ob_get_clean();
		remove_filter( 'gettext', $evil, 10 );

		$this->assertStringNotContainsString( '<script>', $html );
		$this->assertSame( count( $targets ), substr_count( $html, '&lt;script&gt;alert(1)&lt;/script&gt;' ) );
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
		foreach ( $versions as $i => $version ) {
			$this->assertMatchesRegularExpression( '/^\d+\.\d+$/', $version );
			if ( $i > 0 ) {
				$this->assertTrue( version_compare( $versions[ $i - 1 ], $version, '>' ), implode( ' > ', $versions ) );
			}
		}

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
	 * The layout stylesheet is enqueued on the What's New page only, with the plugin
	 * version (ADR 0122).
	 */
	public function test_styles_are_enqueued_on_the_page_only() {
		radplapag_admin_menu();
		$hookname = add_submenu_page( 'radplapag', 'What’s New', 'What’s New', 'manage_options', 'radplapag-whats-new', '__return_null' );
		$this->assertSame( get_plugin_page_hookname( 'radplapag-whats-new', 'radplapag' ), $hookname );

		foreach ( array( 'post.php', 'edit.php', 'index.php', 'plugins.php' ) as $other ) {
			radplapag_whats_new_styles( $other );
			$this->assertFalse( wp_style_is( 'radplapag-whats-new', 'enqueued' ), $other );
		}

		radplapag_whats_new_styles( $hookname );
		$this->assertTrue( wp_style_is( 'radplapag-whats-new', 'enqueued' ) );
		$style = wp_styles()->registered['radplapag-whats-new'];
		$this->assertStringEndsWith( '/admin/css/whats-new.css', $style->src );
		$this->assertSame( RADPLAPAG_VERSION, $style->ver );
	}

	/**
	 * Plugins screen: the plugin's row ends with a What's New link (ADR 0122).
	 */
	public function test_plugin_row_meta_adds_the_link_to_the_plugin_row() {
		$meta = array( 'Version 1', '<a href="#">View details</a>' );
		$out  = radplapag_whats_new_plugin_row_meta( $meta, plugin_basename( RADPLAPAG_PLUGIN_FILE ) );

		$this->assertCount( 3, $out );
		$this->assertSame( $meta, array_slice( $out, 0, 2 ) );
		$this->assertSame(
			'<a href="' . esc_url( admin_url( 'admin.php?page=radplapag-whats-new' ) ) . '" aria-label="What’s New in Radio Player Page">What’s New</a>',
			$out[2]
		);
	}

	/**
	 * Other plugins' rows, users without manage_options and the network admin keep
	 * their meta as is.
	 */
	public function test_plugin_row_meta_leaves_other_cases_alone() {
		$meta = array( 'Version 1' );
		$own  = plugin_basename( RADPLAPAG_PLUGIN_FILE );

		$this->assertSame( $meta, radplapag_whats_new_plugin_row_meta( $meta, 'hello-dolly/hello.php' ) );

		set_current_screen( 'plugins-network' );
		$this->assertTrue( is_network_admin() );
		$this->assertSame( $meta, radplapag_whats_new_plugin_row_meta( $meta, $own ) );
		set_current_screen( 'front' );

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$this->assertSame( $meta, radplapag_whats_new_plugin_row_meta( $meta, $own ) );
	}

	/**
	 * Coming: 0 to 5 titles with no text, dates or versions, so it
	 * never reads as a promise (ADR 0122).
	 */
	public function test_coming_shape() {
		$coming = radplapag_get_whats_coming();

		$this->assertSame( array_values( $coming ), $coming );
		$this->assertLessThanOrEqual( 5, count( $coming ) );
		foreach ( $coming as $item ) {
			$this->assertIsString( $item );
			$this->assertNotSame( '', trim( $item ) );
			$this->assertDoesNotMatchRegularExpression( '/\b\d+\.\d+\b|\b(19|20)\d\d\b/', $item );
		}
	}

	/**
	 * Author note: 1 to 4 paragraphs whose only markup is strong and links to admin
	 * screens the administrator can open, or to the survey in a new tab, saying so to
	 * screen readers (ADR 0122).
	 */
	public function test_author_note_shape() {
		$note = radplapag_get_author_note();

		$this->assertSame( array_values( $note ), $note );
		$this->assertGreaterThanOrEqual( 1, count( $note ) );
		$this->assertLessThanOrEqual( 4, count( $note ) );
		foreach ( $note as $paragraph ) {
			$this->assertNotSame( '', trim( wp_strip_all_tags( $paragraph ) ) );
			$this->assertSame( $paragraph, wp_kses( $paragraph, self::NOTE_HTML ) );

			$xpath = self::parse( $paragraph );
			foreach ( $xpath->query( '//a' ) as $link ) {
				$url = $link->getAttribute( 'href' );
				if ( \RadioPlayerPage\Survey\Survey_Window::URL === $url ) {
					$this->assertSame( '_blank', $link->getAttribute( 'target' ) );
					$this->assertSame( 'noopener noreferrer', $link->getAttribute( 'rel' ) );
					$this->assertSame( ' (opens in a new tab)', $xpath->evaluate( 'string(span[@class="screen-reader-text"])', $link ) );
					continue;
				}
				$this->assertStringStartsWith( admin_url(), $url );
				$this->assertSame( '', $link->getAttribute( 'target' ) );

				$query = array();
				wp_parse_str( (string) wp_parse_url( $url, PHP_URL_QUERY ), $query );
				if ( isset( $query['post_type'] ) ) {
					$type = get_post_type_object( $query['post_type'] );
					$this->assertNotNull( $type, $url );
					$this->assertTrue( current_user_can( $type->cap->edit_posts ), $url );
				}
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
