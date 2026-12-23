<?php
/**
 * Characterization of the admin screens: menu, assets, JS data and meta boxes (3.4.2).
 * The asset versions follow the plugin header (spec 0014, 3.3).
 *
 * @package radio-player-page
 */

namespace RadioPlayerPage\Tests\Integration\Admin;

use RadioPlayerPage\Tests\Integration\Support\Factory;
use RadioPlayerPage\Tests\Integration\Support\Snapshot;
use RuntimeException;
use WP_UnitTestCase;

/**
 * Pins the RPP menu, which assets load on which screen, the shape of radplapagAdmin,
 * radplapag_get_admin_strings() and the meta boxes. Also writes the station meta box
 * fixture that the admin JS tests (Vitest) load.
 */
final class AdminScreensTest extends WP_UnitTestCase {

	/**
	 * Keys of radplapag_get_admin_strings()['strings'], in order.
	 */
	const STRING_KEYS = array(
		'streamUrlRequired',
		'streamUrlInvalid',
		'streamUrlScheme',
		'playerPageRequired',
		'playerPageAlreadyAssigned',
		'monday',
		'tuesday',
		'wednesday',
		'thursday',
		'friday',
		'saturday',
		'sunday',
		'invalidTimeFormat',
		'unnamedProgram',
		'timeSlotOverlapsWithMessage',
		'pleaseSelectProgram',
		'allFieldsRequired',
		'selectProgram',
		'to',
		'remove',
		'removeTimeSlot',
		'scheduleRerun',
		'programNotPublished',
		'programLabel',
		'startTimeLabel',
		'endTimeLabel',
		'seoCount',
		'seoCountOver',
		'seoDefaultDescription',
		'streamTesting',
		'streamUseUrl',
		'streamMountLabel',
		'streamPlays',
		'streamPlaysNoVisualizer',
		'streamPlaylist',
		'streamPlaylistEmpty',
		'streamIcecastMounts',
		'streamIcecastNoMounts',
		'streamShoutcast',
		'streamMixedContentVariant',
		'streamMixedContent',
		'streamManifestNoCors',
		'streamNotAStream',
		'streamHttpError',
		'streamServerOnly',
		'streamUnreachable',
		'streamNotePlaylistMirrors',
		'streamNotePlaylistPrivateEntry',
	);

	/**
	 * Notice printed under a slot whose program is not public.
	 */
	const NOTICE = '<div class="radplapag-program-notice">This radio show is not published; this time slot is not shown on the site.</div>';

	/**
	 * Globals each test starts empty, with their empty value (null makes wp_scripts()
	 * and wp_styles() build a new registry).
	 */
	const ISOLATED = array(
		'wp_scripts'        => null,
		'wp_styles'         => null,
		'menu'              => array(),
		'submenu'           => array(),
		'wp_meta_boxes'     => array(),
		'_registered_pages' => array(),
	);

	/**
	 * Fixture factory.
	 *
	 * @var Factory
	 */
	private $factory_rpp;

	/**
	 * REQUEST_URI before the test (wp_nonce_field() prints it as the referer).
	 *
	 * @var string|null
	 */
	private $request_uri;

	/**
	 * Values of the ISOLATED globals before the test.
	 *
	 * @var array<string, mixed>
	 */
	private $globals = array();

	/**
	 * Logs in an administrator on post.php and starts with empty script, style, menu
	 * and meta box registries.
	 */
	public function set_up() {
		parent::set_up();

		require_once ABSPATH . 'wp-admin/includes/plugin.php';
		require_once ABSPATH . 'wp-admin/includes/template.php';

		radplapag_register_station_meta();
		radplapag_register_program_meta();
		$this->factory_rpp = new Factory();

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );

		foreach ( self::ISOLATED as $name => $empty ) {
			$this->globals[ $name ] = isset( $GLOBALS[ $name ] ) ? $GLOBALS[ $name ] : null;
			$GLOBALS[ $name ]       = $empty; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited , WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound -- Restored in tear_down().
		}

		// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized, WordPress.Security.ValidatedSanitizedInput.MissingUnslash -- Saved to restore it.
		$this->request_uri      = isset( $_SERVER['REQUEST_URI'] ) ? $_SERVER['REQUEST_URI'] : null;
		$_SERVER['REQUEST_URI'] = '/wp-admin/post.php';
	}

	/**
	 * Restores REQUEST_URI and the registries (the blocks' scripts are registered on
	 * init, once per run, and later tests need them).
	 */
	public function tear_down() {
		foreach ( $this->globals as $name => $value ) {
			$GLOBALS[ $name ] = $value; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited, WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound -- Restored as it was.
		}
		if ( null === $this->request_uri ) {
			unset( $_SERVER['REQUEST_URI'] );
		} else {
			$_SERVER['REQUEST_URI'] = $this->request_uri; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Restored as it was.
		}

		parent::tear_down();
	}

	// ── Menu ────────────────────────────────────────────────────────────────────

	/**
	 * RPP is a top-level page at position 30, for manage_options, with the microphone
	 * icon; opening it redirects to the stations list.
	 */
	public function test_admin_menu_adds_the_rpp_top_level_page() {
		radplapag_admin_menu();

		$item = $GLOBALS['menu'][30];
		$this->assertSame( 'RPP', $item[0] );
		$this->assertSame( 'manage_options', $item[1] );
		$this->assertSame( 'radplapag', $item[2] );
		$this->assertSame( 'Radio Stations', $item[3] );
		$this->assertSame( 'dashicons-microphone', $item[6] );
		$this->assertSame( 10, has_action( 'toplevel_page_radplapag', 'radplapag_menu_redirect_to_stations' ) );
	}

	/**
	 * Under RPP, WordPress first adds a link to RPP itself, then Stations and Programs;
	 * radplapag_remove_duplicate_rpp_submenu() leaves only the two lists.
	 */
	public function test_duplicate_rpp_submenu_is_removed() {
		radplapag_admin_menu();
		_add_post_type_submenus();

		$this->assertSame(
			array( 'radplapag', 'edit.php?post_type=radplapag_station', 'edit.php?post_type=radplapag_program' ),
			array_values( wp_list_pluck( $GLOBALS['submenu']['radplapag'], 2 ) )
		);

		radplapag_remove_duplicate_rpp_submenu();

		$this->assertSame(
			array( 'edit.php?post_type=radplapag_station', 'edit.php?post_type=radplapag_program' ),
			array_values( wp_list_pluck( $GLOBALS['submenu']['radplapag'], 2 ) )
		);
	}

	/**
	 * What's New is the third submenu under RPP, after Stations and Programs, for
	 * manage_options (ADR 0115).
	 */
	public function test_whats_new_submenu_is_third() {
		radplapag_admin_menu();
		_add_post_type_submenus();
		radplapag_add_whats_new_page();
		radplapag_remove_duplicate_rpp_submenu();

		$this->assertSame(
			array( 'edit.php?post_type=radplapag_station', 'edit.php?post_type=radplapag_program', 'radplapag-whats-new' ),
			array_values( wp_list_pluck( $GLOBALS['submenu']['radplapag'], 2 ) )
		);
		$item = end( $GLOBALS['submenu']['radplapag'] );
		$this->assertSame( 'manage_options', $item[1] );
	}

	/**
	 * Opening admin.php?page=radplapag redirects to the stations list.
	 */
	public function test_menu_page_redirects_to_the_stations_list() {
		add_filter(
			'wp_redirect',
			static function ( $location ) {
				throw new RuntimeException( $location ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- Test.
			}
		);

		$this->expectException( RuntimeException::class );
		$this->expectExceptionMessage( admin_url( 'edit.php?post_type=radplapag_station' ) );

		radplapag_menu_redirect_to_stations();
	}

	// ── Assets ──────────────────────────────────────────────────────────────────

	/**
	 * Screens without the plugin's assets: no screen, the dashboard, a page, and the
	 * station and program lists.
	 *
	 * @return array<string, array{0: string|null}>
	 */
	public function data_other_screens() {
		return array(
			'no screen'    => array( null ),
			'dashboard'    => array( 'dashboard' ),
			'page'         => array( 'page' ),
			'station list' => array( 'edit-radplapag_station' ),
			'program list' => array( 'edit-radplapag_program' ),
		);
	}

	/**
	 * Outside the station and program edit screens, nothing is enqueued.
	 *
	 * @dataProvider data_other_screens
	 *
	 * @param string|null $screen Screen ID.
	 */
	public function test_admin_scripts_enqueue_nothing_on_other_screens( $screen ) {
		if ( null !== $screen ) {
			set_current_screen( $screen );
		}
		$media = did_action( 'wp_enqueue_media' );

		radplapag_admin_scripts( 'post.php' );
		radplapag_station_edit_scripts();
		radplapag_program_edit_scripts();

		$this->assertFalse( wp_style_is( 'radplapag-admin', 'enqueued' ) );
		$this->assertFalse( wp_script_is( 'radplapag-station-admin', 'enqueued' ) );
		$this->assertFalse( wp_script_is( 'radplapag-program-admin', 'enqueued' ) );
		$this->assertFalse( wp_style_is( 'wp-mediaelement', 'enqueued' ) );
		$this->assertSame( $media, did_action( 'wp_enqueue_media' ) );
	}

	/**
	 * On the station screen: the CSS, media, station-admin.js (after the schedule
	 * rules) and program-admin.js (for the logo and background pickers, and the
	 * welcome audio preview with core MediaElement), all in the footer.
	 */
	public function test_admin_scripts_on_the_station_screen() {
		set_current_screen( 'radplapag_station' );
		$media = did_action( 'wp_enqueue_media' );

		radplapag_admin_scripts( 'post.php' );

		$admin = plugin_dir_url( RADPLAPAG_PLUGIN_FILE ) . 'admin/';
		$style = wp_styles()->registered['radplapag-admin'];
		$this->assertTrue( wp_style_is( 'radplapag-admin', 'enqueued' ) );
		$this->assertSame( $admin . 'css/admin.css', $style->src );
		$this->assertSame( array(), $style->deps );
		$this->assertSame( $this->plugin_version(), $style->ver );

		foreach ( array(
			'radplapag-station-admin' => array( 'station-admin.js', array( 'jquery', 'media-editor', 'radplapag-schedule-rules', 'radplapag-stream-rules', 'radplapag-seo-rules' ) ),
			'radplapag-program-admin' => array( 'program-admin.js', array( 'jquery', 'media-editor', 'wp-mediaelement' ) ),
		) as $handle => list( $file, $deps ) ) {
			$script = wp_scripts()->registered[ $handle ];
			$this->assertTrue( wp_script_is( $handle, 'enqueued' ), $handle );
			$this->assertSame( $admin . 'js/' . $file, $script->src, $handle );
			$this->assertSame( $deps, $script->deps, $handle );
			$this->assertSame( $this->plugin_version(), $script->ver, $handle );
			$this->assertSame( 1, wp_scripts()->get_data( $handle, 'group' ), $handle );
		}
		$this->assertSame( $media + 1, did_action( 'wp_enqueue_media' ) );
		// The welcome audio preview is a core MediaElement player (ADR 0100).
		$this->assertTrue( wp_style_is( 'wp-mediaelement', 'enqueued' ) );

		foreach ( array(
			'radplapag-schedule-rules' => 'schedule-rules.js',
			'radplapag-stream-rules'   => 'stream-rules.js',
			'radplapag-seo-rules'      => 'seo-rules.js',
		) as $handle => $file ) {
			$rules = wp_scripts()->registered[ $handle ];
			$this->assertTrue( wp_script_is( $handle, 'registered' ), $handle );
			$this->assertSame( $admin . 'js/' . $file, $rules->src, $handle );
			$this->assertSame( array(), $rules->deps, $handle );
			$this->assertSame( $this->plugin_version(), $rules->ver, $handle );
			$this->assertSame( 1, wp_scripts()->get_data( $handle, 'group' ), $handle );
		}
	}

	/**
	 * On the program screen, radplapag_admin_scripts() enqueues only the CSS;
	 * radplapag_program_edit_scripts() adds media and program-admin.js.
	 */
	public function test_admin_scripts_on_the_program_screen() {
		set_current_screen( 'radplapag_program' );
		$media = did_action( 'wp_enqueue_media' );

		radplapag_admin_scripts( 'post.php' );

		$this->assertTrue( wp_style_is( 'radplapag-admin', 'enqueued' ) );
		$this->assertFalse( wp_script_is( 'radplapag-station-admin', 'enqueued' ) );
		$this->assertFalse( wp_script_is( 'radplapag-schedule-rules', 'registered' ) );
		$this->assertFalse( wp_script_is( 'radplapag-stream-rules', 'registered' ) );
		$this->assertFalse( wp_script_is( 'radplapag-seo-rules', 'registered' ) );
		$this->assertFalse( wp_script_is( 'radplapag-program-admin', 'enqueued' ) );
		$this->assertFalse( wp_style_is( 'wp-mediaelement', 'enqueued' ) );
		$this->assertSame( $media, did_action( 'wp_enqueue_media' ) );

		radplapag_station_edit_scripts();
		$this->assertSame( $media, did_action( 'wp_enqueue_media' ) );

		radplapag_program_edit_scripts();

		$script = wp_scripts()->registered['radplapag-program-admin'];
		$this->assertTrue( wp_script_is( 'radplapag-program-admin', 'enqueued' ) );
		$this->assertSame( plugin_dir_url( RADPLAPAG_PLUGIN_FILE ) . 'admin/js/program-admin.js', $script->src );
		$this->assertSame( array( 'jquery', 'media-editor' ), $script->deps );
		$this->assertSame( $this->plugin_version(), $script->ver );
		$this->assertSame( 1, wp_scripts()->get_data( 'radplapag-program-admin', 'group' ) );
		$this->assertSame( $media + 1, did_action( 'wp_enqueue_media' ) );
	}

	/**
	 * On the station screen, radplapag_station_edit_scripts() enqueues media.
	 */
	public function test_station_edit_scripts_enqueue_media_on_the_station_screen() {
		set_current_screen( 'radplapag_station' );
		$media = did_action( 'wp_enqueue_media' );

		radplapag_station_edit_scripts();

		$this->assertSame( $media + 1, did_action( 'wp_enqueue_media' ) );
		$this->assertFalse( wp_script_is( 'radplapag-station-admin', 'enqueued' ) );
	}

	/**
	 * The station screen localizes radplapagAdmin: the admin strings with the programs of
	 * the station (ADR 0045) plus the pages of other stations. In the CLI, filter_input()
	 * reads no `post`, so it is a new station and no station is excluded (the exclusion
	 * is checked below and in e2e, phase 2). The site name of the SEO placeholders is
	 * decoded once (ADR 0086).
	 */
	public function test_station_screen_localizes_radplapag_admin() {
		$main  = $this->factory_rpp->page( 'Main Player' );
		$other = $this->factory_rpp->page( 'Other Player' );
		$this->factory_rpp->station( 'Test FM', array( 'player_page' => $main ) );
		$this->factory_rpp->station( 'Other FM', array( 'player_page' => $other ) );
		$this->factory_rpp->program( 'Morning Show' );
		update_option( 'blogname', 'Rock &amp; Roll Radio' );
		set_current_screen( 'radplapag_station' );

		radplapag_admin_scripts( 'post.php' );

		$data = wp_scripts()->get_data( 'radplapag-station-admin', 'data' );
		$this->assertSame( 1, preg_match( '/^var radplapagAdmin = (.*);$/s', $data, $m ) );
		$localized = json_decode( $m[1], true );

		$this->assertSame( array( 'programs', 'strings', 'assignedPlayerPages', 'seo', 'probe' ), array_keys( $localized ) );
		$this->assertSame( array( 'siteName' => 'Rock & Roll Radio' ), $localized['seo'] );
		$this->assertSame( admin_url( 'admin-ajax.php' ), $localized['probe']['ajaxUrl'] );
		$this->assertSame( 1, wp_verify_nonce( $localized['probe']['nonce'], 'radplapag_probe_stream' ) );
		$this->assertSame( radplapag_get_station_programs_for_select( 0 ), $localized['programs'] );
		$this->assertSame( radplapag_get_admin_strings()['strings'], $localized['strings'] );
		$this->assertEqualsCanonicalizing( array( $main, $other ), $localized['assignedPlayerPages'] );
		$this->assertFalse( wp_scripts()->get_data( 'radplapag-program-admin', 'data' ) );
	}

	/**
	 * The pages of other stations: any status but trash, without the excluded station,
	 * without stations that have no page, and each page once.
	 */
	public function test_player_pages_assigned_to_other_stations() {
		$a    = $this->factory_rpp->page( 'A' );
		$b    = $this->factory_rpp->page( 'B' );
		$c    = $this->factory_rpp->page( 'C' );
		$d    = $this->factory_rpp->page( 'D' );
		$self = $this->factory_rpp->station( 'Self', array( 'player_page' => $a ) );
		$this->factory_rpp->station( 'Published', array( 'player_page' => $b ) );
		$this->factory_rpp->station( 'Same page', array( 'player_page' => $b ) );
		$this->factory_rpp->station(
			'Draft',
			array(
				'player_page' => $c,
				'status'      => 'draft',
			)
		);
		$this->factory_rpp->station(
			'Trashed',
			array(
				'player_page' => $d,
				'status'      => 'trash',
			)
		);
		$this->factory_rpp->station( 'No page' );

		$this->assertEqualsCanonicalizing( array( $b, $c ), radplapag_get_player_pages_assigned_to_other_stations( $self ) );
		$this->assertEqualsCanonicalizing( array( $a, $b, $c ), radplapag_get_player_pages_assigned_to_other_stations() );
	}

	/**
	 * Currently, the one-page-per-station rule has a hole: a trashed station does not
	 * hold its page, so another station takes it, and restoring the first one (as a
	 * draft) and publishing it from the list (Quick Edit, no meta box nonce) leaves two
	 * published stations on the same page. Only the first by menu_order and title is
	 * served there; the other one silently never is. K35 of docs/known-issues.md.
	 */
	public function test_currently_restoring_a_trashed_station_shares_its_page() {
		$page  = $this->factory_rpp->page( 'Player' );
		$args  = array(
			'stream_url'  => 'https://example.com/stream.mp3',
			'player_page' => $page,
		);
		$first = $this->factory_rpp->station( 'A first', $args );
		wp_trash_post( $first );

		$this->assertNotContains( $page, radplapag_get_player_pages_assigned_to_other_stations() );
		$second = $this->factory_rpp->station( 'B second', $args );

		wp_untrash_post( $first );
		wp_update_post(
			array(
				'ID'          => $first,
				'post_status' => 'publish',
			)
		);

		$this->assertSame( array( $first, $second ), wp_list_pluck( radplapag_get_stations(), 'id' ) );
		$this->assertSame( array( $page, $page ), array_map( 'intval', wp_list_pluck( radplapag_get_stations(), 'player_page' ) ) );
		$this->go_to( get_permalink( $page ) );
		$this->assertSame( $first, radplapag_get_station_for_current_page()['id'] );
	}

	// ── Admin strings ───────────────────────────────────────────────────────────

	/**
	 * The strings: exactly these keys, all non-empty, and the overlap message with %s.
	 */
	public function test_admin_strings_keys() {
		$strings = radplapag_get_admin_strings();

		$this->assertSame( array( 'programs', 'strings' ), array_keys( $strings ) );
		$this->assertSame( self::STRING_KEYS, array_keys( $strings['strings'] ) );
		foreach ( $strings['strings'] as $key => $value ) {
			$this->assertIsString( $value, $key );
			$this->assertNotSame( '', $value, $key );
		}
		$this->assertSame( 'This time slot overlaps with: %s', $strings['strings']['timeSlotOverlapsWithMessage'] );
		$this->assertSame( 'Rerun', $strings['strings']['scheduleRerun'] );
		$this->assertSame( 'Remove', $strings['strings']['remove'] );
		$this->assertSame( 'Remove Time Slot', $strings['strings']['removeTimeSlot'] );
		$this->assertSame( 'Listen to %s live', $strings['strings']['seoDefaultDescription'] );
		$this->assertSame( 'The server answers with HTTP error %d. Check the address.', $strings['strings']['streamHttpError'] );
	}

	/**
	 * The programs for the schedule selects: published and draft, by title, as
	 * `id` (int) and `name`; pending, private and trashed ones are left out.
	 */
	public function test_admin_strings_programs() {
		$this->assertSame( array(), radplapag_get_admin_strings()['programs'] );

		$night   = $this->factory_rpp->program( 'Night Owl' );
		$morning = $this->factory_rpp->program( 'Morning Show' );
		$draft   = $this->factory_rpp->program( 'Draft Show', array(), 'draft' );
		$this->factory_rpp->program( 'Pending Show', array(), 'pending' );
		$this->factory_rpp->program( 'Private Show', array(), 'private' );
		$this->factory_rpp->program( 'Trashed Show', array(), 'trash' );

		$this->assertSame(
			array(
				array(
					'id'   => $draft,
					'name' => 'Draft Show',
				),
				array(
					'id'   => $morning,
					'name' => 'Morning Show',
				),
				array(
					'id'   => $night,
					'name' => 'Night Owl',
				),
			),
			radplapag_get_admin_strings()['programs']
		);
	}

	// ── Meta boxes ──────────────────────────────────────────────────────────────

	/**
	 * Station: Details and Weekly Schedule, in the normal context; program: Details.
	 */
	public function test_meta_boxes_are_registered() {
		radplapag_add_station_meta_boxes();
		radplapag_add_program_meta_boxes();

		$boxes = array();
		foreach ( $GLOBALS['wp_meta_boxes'] as $type => $contexts ) {
			foreach ( $contexts as $context => $priorities ) {
				foreach ( $priorities as $priority => $by_id ) {
					foreach ( $by_id as $id => $box ) {
						$boxes[] = array( $type, $context, $priority, $id, $box['title'], $box['callback'] );
					}
				}
			}
		}

		$this->assertSame(
			array(
				array( 'radplapag_station', 'normal', 'default', 'radplapag_station_details', 'Details', 'radplapag_render_station_details_meta_box' ),
				array( 'radplapag_station', 'normal', 'default', 'radplapag_station_schedule', 'Weekly Schedule', 'radplapag_render_station_schedule_meta_box' ),
				array( 'radplapag_station', 'normal', 'default', 'radplapag_station_seo', 'SEO', 'radplapag_render_station_seo_meta_box' ),
				array( 'radplapag_program', 'normal', 'default', 'radplapag_program_details', 'Details', 'radplapag_render_program_meta_boxes' ),
			),
			$boxes
		);
	}

	/**
	 * The station details box prints a nonce for `radplapag_station_meta` that verifies.
	 */
	public function test_station_details_box_prints_a_valid_nonce() {
		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM' ) );

		$this->assertSame( 1, preg_match( '/name="radplapag_station_meta_nonce" value="([^"]+)"/', $html, $m ) );
		$this->assertSame( 1, wp_verify_nonce( $m[1], 'radplapag_station_meta' ) );
	}

	/**
	 * A station without meta: no page selected, empty URL, neutral and oscilloscope
	 * selected, no previews and the remove buttons hidden.
	 */
	public function test_station_details_box_defaults() {
		$this->factory_rpp->page( 'Main Player' );
		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM' ) );

		$this->assertStringNotContainsString( 'selected', $this->select( $html, 'radplapag_station_player_page' ) );
		$this->assertStringContainsString( 'name="radplapag_station_stream_url" id="radplapag_station_stream_url" value=""', $html );
		$this->assertSame( array( 'neutral' ), $this->selected( $html, 'radplapag_station_theme_color' ) );
		$this->assertSame( array( 'oscilloscope' ), $this->selected( $html, 'radplapag_station_visualizer' ) );
		$this->assertSame( array( 'dots' ), $this->selected( $html, 'radplapag_station_static_animation' ) );
		$this->assertSame( array( 'red' ), $this->selected( $html, 'radplapag_station_static_animation_color' ) );
		$this->assertStringNotContainsString( '<img', $html );
		$this->assertStringNotContainsString( '<audio', $html );
		$this->assertStringContainsString( '<div class="radplapag-station-audio-preview">', $html );
		$this->assertStringNotContainsString( 'data-audio-url', $html );
		$this->assertSame( 3, substr_count( $html, ' style="display:none;"' ) );
	}

	/**
	 * With a welcome audio, the preview is the audio element that core MediaElement
	 * turns into its player, and the wrapper keeps the URL for the admin JS (ADR 0100).
	 */
	public function test_station_details_box_welcome_audio_preview() {
		$intro   = $this->factory_rpp->audio( 'intro' );
		$station = $this->factory_rpp->station( 'Test FM', array( 'intro_audio_id' => $intro ) );
		$url     = static function () {
			return 'https://example.test/intro.mp3?a=1&b=2';
		};
		add_filter( 'wp_get_attachment_url', $url );

		$html = $this->render( 'radplapag_render_station_details_meta_box', $station );
		remove_filter( 'wp_get_attachment_url', $url );

		$this->assertSame(
			1,
			preg_match(
				'#<div class="radplapag-station-audio-preview" data-audio-url="https://example\.test/intro\.mp3\?a=1&\#038;b=2">\s*'
				. '<audio class="wp-audio-shortcode" controls preload="metadata" src="https://example\.test/intro\.mp3\?a=1&\#038;b=2" style="width: 100%;"></audio>\s*'
				. '</div>#',
				$html
			)
		);
	}

	/**
	 * The first row is the Streaming URL column and then Player Page; the hide
	 * title checkbox, with its label, sits in the last row after Welcome Audio,
	 * first after the heading of the cell that is the second child of the row;
	 * unchecked without the meta (ADR 0054, ADR 0067, ADR 0068, ADR 0073).
	 */
	public function test_details_box_hide_title_checkbox_next_to_welcome_audio() {
		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM' ) );

		$this->assertSame( 1, preg_match( '#<input type="checkbox" name="radplapag_station_hide_title" id="radplapag_station_hide_title" value="1"\s*>#', $html ) );
		$this->assertStringContainsString( '<label for="radplapag_station_hide_title">Hide station name in the player</label>', $html );
		$this->assertSame(
			1,
			preg_match( '#<div class="radplapag-form-row">\s*<div class="radplapag-stream-column">\s*<p class="radplapag-field-wrap" data-field="stream_url".*?</details>\s*</div>\s*<p class="radplapag-field-wrap" data-field="player_page">.*?</p>\s*</div>#s', $html )
		);
		$this->assertSame(
			1,
			preg_match( '#<div class="radplapag-station-audio-wrapper">.*?</div>\s*</div>\s*<div class="radplapag-field-wrap" role="group" aria-labelledby="radplapag_station_display_title">\s*<label id="radplapag_station_display_title">.*?</label>\s*<p class="radplapag-field-wrap" data-field="hide_title">.*?</p>\s*<p class="radplapag-field-wrap" data-field="show_song">.*?</div>\s*</div>\s*$#s', $html )
		);
	}

	/**
	 * Player Page has its help right after the select, which points to it with
	 * aria-describedby, before the error message (ADR 0073).
	 */
	public function test_details_box_player_page_help_describes_the_select() {
		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM' ) );

		$this->assertStringContainsString( '<select name="radplapag_station_player_page" id="radplapag_station_player_page" class="radplapag-field-select radplapag-player-page" aria-describedby="radplapag_station_player_page_description">', $html );
		$this->assertSame(
			1,
			preg_match( '#</select>\s*<span id="radplapag_station_player_page_description" class="description">The player replaces this whole page, so an empty page works best\. Each page can be used by only one radio station\.</span>\s*<span class="radplapag-field-error-message"#', $html )
		);
	}

	/**
	 * The cell of the two checkboxes is a group named by its "Player Display"
	 * heading, a label without `for` that comes first (ADR 0073).
	 */
	public function test_details_box_checkboxes_cell_is_a_group_with_its_heading() {
		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM' ) );

		$this->assertSame(
			1,
			preg_match( '#<div class="radplapag-field-wrap" role="group" aria-labelledby="radplapag_station_display_title">\s*<label id="radplapag_station_display_title"><strong>Player Display</strong></label>\s*<p class="radplapag-field-wrap" data-field="hide_title">#', $html )
		);
	}

	/**
	 * The show song checkbox, with its label and its description, sits below the
	 * hide title checkbox, in the same cell; unchecked without the meta (ADR 0068).
	 */
	public function test_details_box_show_song_checkbox_below_hide_title() {
		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM' ) );

		$this->assertSame( 1, preg_match( '#<input type="checkbox" name="radplapag_station_show_song" id="radplapag_station_show_song" value="1" aria-describedby="radplapag_station_show_song_description"\s*>#', $html ) );
		$this->assertStringContainsString( '<label for="radplapag_station_show_song">Show current song</label>', $html );
		$this->assertSame(
			1,
			preg_match( '#<p class="radplapag-field-wrap" data-field="hide_title">.*?</p>\s*<p class="radplapag-field-wrap" data-field="show_song">.*?</p>\s*<p id="radplapag_station_show_song_description" class="description">[^<]+</p>\s*<p class="radplapag-field-wrap" data-field="show_site_link">#s', $html )
		);
	}

	/**
	 * With the show song meta, the checkbox is checked.
	 */
	public function test_details_box_show_song_checkbox_checked_with_the_meta() {
		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM', array( 'show_song' => '1' ) ) );

		$this->assertStringContainsString( 'aria-describedby="radplapag_station_show_song_description"  checked=\'checked\'', $html );
	}

	/**
	 * The show site link checkbox, with its label and its description, closes the
	 * Player Display group, after the show song description; unchecked without
	 * the meta (ADR 0085).
	 */
	public function test_details_box_show_site_link_checkbox_last_in_the_group() {
		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM' ) );

		$this->assertSame( 1, preg_match( '#<input type="checkbox" name="radplapag_station_show_site_link" id="radplapag_station_show_site_link" value="1" aria-describedby="radplapag_station_show_site_link_description"\s*>#', $html ) );
		$this->assertStringContainsString( '<label for="radplapag_station_show_site_link">Show link to your website</label>', $html );
		$this->assertSame(
			1,
			preg_match( '#<p id="radplapag_station_show_song_description" class="description">[^<]+</p>\s*<p class="radplapag-field-wrap" data-field="show_site_link">\s*<input[^>]*>\s*<label[^>]*>[^<]+</label>\s*</p>\s*<p id="radplapag_station_show_site_link_description" class="description">Shows an arrow at the top of the player that opens your website&\#039;s homepage in a new tab, so the live stream keeps playing\.</p>\s*</div>\s*</div>\s*$#s', $html )
		);
	}

	/**
	 * With the show site link meta, the checkbox is checked.
	 */
	public function test_details_box_show_site_link_checkbox_checked_with_the_meta() {
		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM', array( 'show_site_link' => '1' ) ) );

		$this->assertSame( 1, preg_match( '#id="radplapag_station_show_site_link" value="1" aria-describedby="radplapag_station_show_site_link_description"\s*checked=\'checked\'#', $html ) );
	}

	// SEO box (ADR 0086).

	/**
	 * The SEO box prints the title field, then the description, each in its own
	 * wrap with its label, help and an empty counter, linked by aria-describedby;
	 * no nonce of its own (the one of Details covers the form).
	 */
	public function test_seo_box_fields() {
		$html = $this->render( 'radplapag_render_station_seo_meta_box', $this->factory_rpp->station( 'Test FM' ) );

		$this->assertStringNotContainsString( 'nonce', $html );
		$this->assertSame(
			1,
			preg_match(
				'#^\s*<p class="radplapag-field-wrap" data-field="seo_title">\s*'
				. '<label for="radplapag_station_seo_title"><strong>SEO Title</strong></label><br>\s*'
				. '<input type="text" name="radplapag_station_seo_title" id="radplapag_station_seo_title" value="" class="large-text radplapag-field-input" placeholder="Test FM" aria-describedby="radplapag_station_seo_title_description radplapag_station_seo_title_count">\s*'
				. '<span id="radplapag_station_seo_title_description" class="description">[^<]+</span>\s*'
				. '<span id="radplapag_station_seo_title_count" class="radplapag-seo-count"></span>\s*'
				. '</p>\s*'
				. '<p class="radplapag-field-wrap" data-field="seo_description">\s*'
				. '<label for="radplapag_station_seo_description"><strong>Meta Description</strong></label><br>\s*'
				. '<textarea name="radplapag_station_seo_description" id="radplapag_station_seo_description" rows="3" class="large-text radplapag-field-textarea" placeholder="Listen to Test FM live" aria-describedby="radplapag_station_seo_description_description radplapag_station_seo_description_count"></textarea>\s*'
				. '<span id="radplapag_station_seo_description_description" class="description">[^<]+</span>\s*'
				. '<span id="radplapag_station_seo_description_count" class="radplapag-seo-count"></span>\s*'
				. '</p>\s*$#',
				$html
			)
		);
	}

	/**
	 * The saved SEO fields fill the controls, escaped.
	 */
	public function test_seo_box_shows_the_saved_values() {
		$html = $this->render(
			'radplapag_render_station_seo_meta_box',
			$this->factory_rpp->station(
				'Test FM',
				array(
					'seo_title'       => 'Rock & Roll "Live"',
					'seo_description' => 'News & <music>',
				)
			)
		);

		$this->assertStringContainsString( 'id="radplapag_station_seo_title" value="Rock &amp; Roll &quot;Live&quot;"', $html );
		$this->assertStringContainsString( '>News &amp;</textarea>', $html );
	}

	/**
	 * Without a station title, the placeholders use the site name, decoded once as
	 * on the player page.
	 */
	public function test_seo_box_placeholders_use_the_site_name_without_a_title() {
		update_option( 'blogname', 'Rock &amp; Roll Radio' );

		$html = $this->render( 'radplapag_render_station_seo_meta_box', $this->factory_rpp->station( '' ) );

		$this->assertStringContainsString( 'placeholder="Rock &amp; Roll Radio" aria-describedby="radplapag_station_seo_title_description', $html );
		$this->assertStringContainsString( 'placeholder="Listen to Rock &amp; Roll Radio live"', $html );
	}

	/**
	 * With the hide title meta, the checkbox is checked.
	 */
	public function test_details_box_hide_title_checkbox_checked_with_the_meta() {
		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM', array( 'hide_title' => '1' ) ) );

		$this->assertStringContainsString( 'id="radplapag_station_hide_title" value="1"  checked=\'checked\'', $html );
	}

	/**
	 * Unknown theme, visualizer, static animation and color values fall back to the
	 * first of the list.
	 */
	public function test_station_details_box_unknown_values_fall_back() {
		$station = $this->factory_rpp->station( 'Test FM' );
		// Below the registered sanitizer, as an old or foreign writer would leave them.
		// phpcs:disable WordPress.DB.DirectDatabaseQuery, WordPress.DB.SlowDBQuery -- Test data.
		foreach ( array(
			'radplapag_station_theme_color'            => 'teal',
			'radplapag_station_visualizer'             => 'spiral',
			'radplapag_station_static_animation'       => 'wave',
			'radplapag_station_static_animation_color' => 'neutral',
		) as $key => $value ) {
			$GLOBALS['wpdb']->insert(
				$GLOBALS['wpdb']->postmeta,
				array(
					'post_id'    => $station,
					'meta_key'   => $key,
					'meta_value' => $value,
				)
			);
		}
		// phpcs:enable
		wp_cache_delete( $station, 'post_meta' );

		$html = $this->render( 'radplapag_render_station_details_meta_box', $station );

		$this->assertSame( array( 'neutral' ), $this->selected( $html, 'radplapag_station_theme_color' ) );
		$this->assertSame( array( 'oscilloscope' ), $this->selected( $html, 'radplapag_station_visualizer' ) );
		$this->assertSame( array( 'dots' ), $this->selected( $html, 'radplapag_station_static_animation' ) );
		$this->assertSame( array( 'red' ), $this->selected( $html, 'radplapag_station_static_animation_color' ) );
	}

	/**
	 * The static animation and its color are a row of their own right after the one of
	 * the color scheme and the visualizer, with the options of Station::* in order and
	 * the saved values selected (ADR 0120).
	 */
	public function test_details_box_static_animation_row() {
		$html = $this->render(
			'radplapag_render_station_details_meta_box',
			$this->factory_rpp->station(
				'Test FM',
				array(
					'static_animation'       => 'sweep',
					'static_animation_color' => 'blue',
				)
			)
		);

		$this->assertSame( 1, preg_match( '#<select name="radplapag_station_visualizer".*?</select>\s*</p>\s*</div>\s*<div class="radplapag-form-row">\s*<p class="radplapag-field-wrap">\s*<label for="radplapag_station_static_animation"><strong>Static Animation</strong></label><br>\s*<select name="radplapag_station_static_animation" id="radplapag_station_static_animation" class="radplapag-field-select">.*?</select>\s*</p>\s*<p class="radplapag-field-wrap">\s*<label for="radplapag_station_static_animation_color"><strong>Static Animation Color</strong></label><br>\s*<select name="radplapag_station_static_animation_color" id="radplapag_station_static_animation_color" class="radplapag-field-select">.*?</select>\s*</p>\s*</div>#s', $html ) );
		preg_match_all( '#<option value="([^"]*)"[^>]*>([^<]*)</option>#', $this->select( $html, 'radplapag_station_static_animation' ), $animations );
		$this->assertSame( array( 'dots', 'sweep', 'scanner' ), $animations[1] );
		$this->assertSame( array( 'Dots', 'Sweep', 'Scanner' ), $animations[2] );
		preg_match_all( '#<option value="([^"]*)"[^>]*>([^<]*)</option>#', $this->select( $html, 'radplapag_station_static_animation_color' ), $colors );
		$this->assertSame( array( 'red', 'white', 'green', 'blue', 'yellow', 'purple', 'orange', 'pink' ), $colors[1] );
		$this->assertSame( array( 'Red', 'White', 'Green', 'Blue', 'Yellow', 'Purple', 'Orange', 'Pink' ), $colors[2] );
		$this->assertSame( array( 'sweep' ), $this->selected( $html, 'radplapag_station_static_animation' ) );
		$this->assertSame( array( 'blue' ), $this->selected( $html, 'radplapag_station_static_animation_color' ) );
	}

	/**
	 * The page select lists published pages only.
	 */
	public function test_station_details_box_lists_published_pages() {
		$this->factory_rpp->page( 'Main Player' );
		self::factory()->post->create(
			array(
				'post_type'   => 'page',
				'post_title'  => 'Draft Page',
				'post_status' => 'draft',
			)
		);

		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM' ) );

		$this->assertStringContainsString( '>Main Player</option>', $html );
		$this->assertStringNotContainsString( 'Draft Page', $html );
	}

	/**
	 * When the assigned page stops being published (draft, private, scheduled), the
	 * select still lists it, selected, with its status in the label, and a notice
	 * says the player is not shown until it is published (K36).
	 */
	public function test_details_box_lists_an_assigned_page_that_is_not_published_with_its_status_and_a_notice() {
		$page    = $this->factory_rpp->page( 'Player' );
		$station = $this->factory_rpp->station( 'Test FM', array( 'player_page' => $page ) );
		wp_update_post(
			array(
				'ID'          => $page,
				'post_status' => 'private',
			)
		);

		$html = $this->render( 'radplapag_render_station_details_meta_box', $station );

		$this->assertSame( array( (string) $page ), $this->selected( $html, 'radplapag_station_player_page' ) );
		$this->assertStringContainsString( '>Player (Private)</option>', $this->select( $html, 'radplapag_station_player_page' ) );
		$this->assertStringContainsString(
			'<span class="radplapag-field-notice">This page is not published; the player is not shown until it is.</span>',
			$html
		);
	}

	/**
	 * A published assigned page is listed once, without a status or the notice (K36).
	 */
	public function test_details_box_does_not_warn_about_a_published_assigned_page() {
		$page    = $this->factory_rpp->page( 'Player' );
		$station = $this->factory_rpp->station( 'Test FM', array( 'player_page' => $page ) );

		$html = $this->render( 'radplapag_render_station_details_meta_box', $station );

		$this->assertSame( 1, substr_count( $this->select( $html, 'radplapag_station_player_page' ), 'value="' . $page . '"' ) );
		$this->assertStringContainsString( '>Player</option>', $html );
		$this->assertStringNotContainsString( 'This page is not published', $html );
	}

	/**
	 * With a static front page, the posts page never shows the player, so the
	 * select leaves it out (K27).
	 */
	public function test_details_box_leaves_out_the_posts_page() {
		$posts_page = $this->factory_rpp->page( 'Blog' );
		update_option( 'show_on_front', 'page' );
		update_option( 'page_for_posts', $posts_page );

		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM' ) );

		$this->assertStringNotContainsString( 'value="' . $posts_page . '"', $this->select( $html, 'radplapag_station_player_page' ) );
		$this->assertStringNotContainsString( 'This page is the posts page', $html );
	}

	/**
	 * A station already assigned to the posts page keeps it, selected, with a
	 * notice that the player is not shown on it (K27).
	 */
	public function test_details_box_warns_when_the_assigned_page_is_the_posts_page() {
		$posts_page = $this->factory_rpp->page( 'Blog' );
		$station    = $this->factory_rpp->station( 'Test FM', array( 'player_page' => $posts_page ) );
		update_option( 'show_on_front', 'page' );
		update_option( 'page_for_posts', $posts_page );

		$html = $this->render( 'radplapag_render_station_details_meta_box', $station );

		$this->assertSame( array( (string) $posts_page ), $this->selected( $html, 'radplapag_station_player_page' ) );
		$this->assertSame( 1, substr_count( $this->select( $html, 'radplapag_station_player_page' ), 'value="' . $posts_page . '"' ) );
		$this->assertStringContainsString(
			'<span class="radplapag-field-notice">This page is the posts page; the player is not shown on it.</span>',
			$html
		);
	}

	/**
	 * With the latest posts on the front page, page_for_posts is not the posts
	 * page, so it is listed like any other, without the notice (K27).
	 */
	public function test_details_box_lists_page_for_posts_when_the_front_page_shows_posts() {
		$posts_page = $this->factory_rpp->page( 'Blog' );
		$station    = $this->factory_rpp->station( 'Test FM', array( 'player_page' => $posts_page ) );
		update_option( 'show_on_front', 'posts' );
		update_option( 'page_for_posts', $posts_page );

		$html = $this->render( 'radplapag_render_station_details_meta_box', $station );

		$this->assertSame( array( (string) $posts_page ), $this->selected( $html, 'radplapag_station_player_page' ) );
		$this->assertStringNotContainsString( 'This page is the posts page', $html );
	}

	/**
	 * On an https site, a saved http stream shows the mixed content notice next to
	 * the URL, tied to the input with aria-describedby (C13).
	 */
	public function test_details_box_warns_about_an_http_stream_on_an_https_site() {
		add_filter( 'home_url', array( $this, 'https_home_url' ) );
		$station = $this->factory_rpp->station( 'Test FM', array( 'stream_url' => 'http://stream.example.test/live.mp3' ) );

		$html = $this->render( 'radplapag_render_station_details_meta_box', $station );

		$this->assertStringContainsString( '<p class="radplapag-field-wrap" data-field="stream_url" data-site-scheme="https">', $html );
		$this->assertStringContainsString( 'aria-describedby="radplapag_station_stream_url_notice"', $html );
		$this->assertStringContainsString(
			'<span id="radplapag_station_stream_url_notice" class="radplapag-field-notice">This stream uses http:// and this site uses https://; browsers block it, so it will not play.</span>',
			$html
		);
	}

	/**
	 * Next to the URL, a "Test Stream" button that does not submit, tied to an
	 * empty status region printed for the JS, and the help in a details element,
	 * all in the column of the field (spec 0018, A6 and A7).
	 */
	public function test_details_box_prints_the_stream_test_button_result_and_help() {
		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM' ) );

		$this->assertSame(
			1,
			preg_match( '#<div class="radplapag-stream-column">\s*<p class="radplapag-field-wrap" data-field="stream_url".*?</p>\s*<div id="radplapag_stream_test_result" class="radplapag-stream-test-result" role="status"></div>\s*<details class="radplapag-stream-help">.*?</details>\s*</div>#s', $html )
		);
		$this->assertStringContainsString( '<button type="button" class="button radplapag-stream-test" aria-describedby="radplapag_stream_test_result">Test Stream</button>', $html );
		$this->assertStringContainsString( '<summary>Which URL do I use?</summary>', $html );
		foreach ( array( 'Icecast', 'Shoutcast', 'AzuraCast', 'Centova Cast', '/;', '.pls' ) as $text ) {
			$this->assertStringContainsString( $text, $this->help( $html ), $text );
		}
	}

	/**
	 * The help text is translatable: every paragraph goes through gettext.
	 */
	public function test_details_box_translates_the_stream_help() {
		$translate = function ( $translation, $text, $domain ) {
			return 'radio-player-page' === $domain && false !== strpos( $text, 'Icecast' ) ? '[translated]' : $translation;
		};
		add_filter( 'gettext', $translate, 10, 3 );

		$html = $this->render( 'radplapag_render_station_details_meta_box', $this->factory_rpp->station( 'Test FM' ) );

		remove_filter( 'gettext', $translate, 10 );
		$this->assertStringContainsString( '[translated]', $this->help( $html ) );
		$this->assertStringNotContainsString( 'Icecast', $this->help( $html ) );
	}

	/**
	 * The help details element of the stream field.
	 *
	 * @param string $html Meta box HTML.
	 * @return string
	 */
	private function help( $html ) {
		return preg_match( '#<details class="radplapag-stream-help">.*?</details>#s', $html, $match ) ? $match[0] : '';
	}

	/**
	 * Without an http stream on an https site, the notice is printed hidden, for the
	 * JS, and the input does not point to it (C13).
	 *
	 * @return array<string, array{0: string, 1: string}>
	 */
	public function data_no_mixed_content() {
		return array(
			'http stream on an http site'   => array( 'http', 'http://stream.example.test/live.mp3' ),
			'https stream on an https site' => array( 'https', 'https://stream.example.test/live.mp3' ),
			'no stream on an https site'    => array( 'https', '' ),
		);
	}

	/**
	 * See data_no_mixed_content().
	 *
	 * @dataProvider data_no_mixed_content
	 *
	 * @param string $site_scheme Scheme of home_url().
	 * @param string $stream_url  Saved stream URL.
	 */
	public function test_details_box_hides_the_notice_without_mixed_content( $site_scheme, $stream_url ) {
		if ( 'https' === $site_scheme ) {
			add_filter( 'home_url', array( $this, 'https_home_url' ) );
		}
		$station = $this->factory_rpp->station( 'Test FM', array( 'stream_url' => $stream_url ) );

		$html = $this->render( 'radplapag_render_station_details_meta_box', $station );

		$this->assertStringContainsString( 'data-field="stream_url" data-site-scheme="' . $site_scheme . '">', $html );
		$this->assertStringNotContainsString( 'aria-describedby="radplapag_station_stream_url_notice"', $html );
		$this->assertStringContainsString( '<span id="radplapag_station_stream_url_notice" class="radplapag-field-notice" hidden>', $html );
	}

	/**
	 * Filter for home_url(): the same URL with https.
	 *
	 * @param string $url URL.
	 * @return string
	 */
	public function https_home_url( $url ) {
		return set_url_scheme( $url, 'https' );
	}

	/**
	 * Without a schedule, or with invalid JSON, the box prints the seven days, empty,
	 * inside #radplapag-station-cpt-container.
	 *
	 * @return array<string, array{0: array<string, mixed>}>
	 */
	public function data_empty_schedules() {
		return array(
			'no schedule'  => array( array() ),
			'invalid JSON' => array( array( 'schedule' => '{not json' ) ),
		);
	}

	/**
	 * See data_empty_schedules().
	 *
	 * @dataProvider data_empty_schedules
	 *
	 * @param array<string, mixed> $meta Station meta.
	 */
	public function test_schedule_box_without_slots( array $meta ) {
		$html = $this->render( 'radplapag_render_station_schedule_meta_box', $this->factory_rpp->station( 'Test FM', $meta ) );

		$this->assertStringStartsWith( '<div id="radplapag-station-cpt-container">', trim( $html ) );
		$this->assertSame( 1, preg_match_all( '/class="radplapag-schedule-wrapper"/', $html ) );
		preg_match_all( '/class="radplapag-schedule-day" data-day="([a-z]+)"/', $html, $m );
		$this->assertSame( array( 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday' ), $m[1] );
		$this->assertSame( 7, substr_count( $html, 'class="button radplapag-add-program"' ) );
		$this->assertStringNotContainsString( 'radplapag-program-row', $html );
		$this->assertStringNotContainsString( 'nonce', $html );
	}

	/**
	 * A slot whose program is trashed keeps its program selected, with the status in
	 * the option text, and prints the notice under the row, so the station can still
	 * be saved (K41 of docs/known-issues.md, ADR 0045).
	 */
	public function test_schedule_box_keeps_a_slot_whose_program_is_trashed() {
		$program = $this->factory_rpp->program( 'Morning Show' );
		$station = $this->station_with_slot( $program );
		wp_trash_post( $program );

		$html = $this->render( 'radplapag_render_station_schedule_meta_box', $station );
		$name = 'radplapag_station_schedule[monday][0][program_id]';

		$this->assertSame( array( (string) $program ), $this->selected( $html, $name ) );
		$this->assertStringContainsString( '>Morning Show (Trash)</option>', $this->select( $html, $name ) );
		$this->assertStringContainsString( 'name="radplapag_station_schedule[monday][0][start]" value="07:00"', $html );
		$this->assertSame( 1, substr_count( $html, self::NOTICE ) );
	}

	/**
	 * The link of a saved slot shows "Remove" and keeps "Remove Time Slot" as its
	 * accessible name, which starts with the visible text (spec 0023, A6).
	 */
	public function test_schedule_box_remove_link_shows_remove() {
		$station = $this->station_with_slot( $this->factory_rpp->program( 'Morning Show' ) );

		$html = $this->render( 'radplapag_render_station_schedule_meta_box', $station );

		$this->assertStringContainsString( '<a href="#" class="submitdelete radplapag-remove-program" aria-label="Remove Time Slot">Remove</a>', $html );
	}

	/**
	 * "Remove" carries the "time slot link" context for translators, both in the
	 * printed link and in the string of the JS that builds new slots.
	 */
	public function test_remove_link_text_has_a_translator_context() {
		$translate = function ( $translation, $text, $context, $domain ) {
			return 'radio-player-page' === $domain && 'Remove' === $text && 'time slot link' === $context ? '[remove]' : $translation;
		};
		add_filter( 'gettext_with_context', $translate, 10, 4 );
		$station = $this->station_with_slot( $this->factory_rpp->program( 'Morning Show' ) );

		$html    = $this->render( 'radplapag_render_station_schedule_meta_box', $station );
		$strings = radplapag_get_admin_strings();

		remove_filter( 'gettext_with_context', $translate, 10 );
		$this->assertStringContainsString( 'aria-label="Remove Time Slot">[remove]</a>', $html );
		$this->assertSame( '[remove]', $strings['strings']['remove'] );
	}

	/**
	 * A slot whose program was deleted for good keeps its program ID selected, as
	 * "Radio Show #ID (Deleted)", and prints the notice under the row, so the station can
	 * still be saved (K106 of docs/known-issues.md, ADR 0062).
	 */
	public function test_schedule_box_keeps_a_slot_whose_program_is_deleted() {
		$program = $this->factory_rpp->program( 'Morning Show' );
		$station = $this->station_with_slot( $program );
		wp_delete_post( $program, true );

		$html = $this->render( 'radplapag_render_station_schedule_meta_box', $station );
		$name = 'radplapag_station_schedule[monday][0][program_id]';

		$this->assertSame( array( (string) $program ), $this->selected( $html, $name ) );
		$this->assertStringContainsString( '>Radio Show #' . $program . ' (Deleted)</option>', $this->select( $html, $name ) );
		$this->assertStringContainsString( 'name="radplapag_station_schedule[monday][0][start]" value="07:00"', $html );
		$this->assertSame( 1, substr_count( $html, self::NOTICE ) );
	}

	/**
	 * Draft and password-protected programs are not public: their slot keeps the
	 * program, with its status, and prints the notice (C10 in the admin, ADR 0045).
	 *
	 * @return array<string, array{0: string, 1: string}>
	 */
	public function data_not_public_programs() {
		return array(
			'draft'              => array( 'draft', 'Night Owl (Draft)' ),
			'password protected' => array( 'password', 'Night Owl (Password protected)' ),
		);
	}

	/**
	 * See data_not_public_programs().
	 *
	 * @dataProvider data_not_public_programs
	 *
	 * @param string $state Program state.
	 * @param string $label Expected option text.
	 */
	public function test_schedule_box_warns_about_a_program_that_is_not_public( $state, $label ) {
		$program = 'draft' === $state
			? $this->factory_rpp->program( 'Night Owl', array(), 'draft' )
			: $this->password_protected( $this->factory_rpp->program( 'Night Owl' ) );
		$station = $this->station_with_slot( $program );

		$html = $this->render( 'radplapag_render_station_schedule_meta_box', $station );
		$name = 'radplapag_station_schedule[monday][0][program_id]';

		$this->assertSame( array( (string) $program ), $this->selected( $html, $name ) );
		$this->assertStringContainsString( '>' . $label . '</option>', $this->select( $html, $name ) );
		$this->assertSame( 1, substr_count( $html, self::NOTICE ) );
	}

	/**
	 * A slot of a published program prints no notice.
	 */
	public function test_schedule_box_does_not_warn_about_a_published_program() {
		$program = $this->factory_rpp->program( 'Morning Show' );
		$station = $this->station_with_slot( $program );

		$html = $this->render( 'radplapag_render_station_schedule_meta_box', $station );

		$this->assertStringContainsString( '>Morning Show</option>', $html );
		$this->assertStringNotContainsString( 'radplapag-program-notice', $html );
	}

	/**
	 * Each day is a fieldset named by its legend, and the program, start and end of
	 * each slot have a screen reader label tied by `for`/`id`; the names do not
	 * change (AX3, AX4 and the meta box part of AX2 in docs/known-issues.md).
	 */
	public function test_schedule_box_names_each_slot_field() {
		$program = $this->factory_rpp->program( 'Morning Show' );
		$station = $this->station_with_slot( $program );

		$html = $this->render( 'radplapag_render_station_schedule_meta_box', $station );

		$this->assertSame( 7, preg_match_all( '/<fieldset class="radplapag-schedule-day" data-day="[a-z]+">\s*<legend class="radplapag-schedule-day-legend">/', $html ) );
		$this->assertStringContainsString( '<legend class="radplapag-schedule-day-legend">Monday</legend>', $html );
		$this->assertStringNotContainsString( '<h4', $html );
		$fields = array(
			'program' => array( 'Radio Show', '<select name="radplapag_station_schedule[monday][0][program_id]"' ),
			'start'   => array( 'Start time', '<input type="time" name="radplapag_station_schedule[monday][0][start]"' ),
			'end'     => array( 'End time', '<input type="time" name="radplapag_station_schedule[monday][0][end]"' ),
		);
		foreach ( $fields as $field => list( $label, $control ) ) {
			$id = 'radplapag-slot-monday-0-' . $field;
			$this->assertSame( 1, substr_count( $html, '<label class="screen-reader-text" for="' . $id . '">' . $label . '</label>' ), $field );
			$this->assertSame( 1, preg_match( '#' . preg_quote( $control, '#' ) . '[^>]* id="' . $id . '">#', $html ), $field );
		}
	}

	/**
	 * The station list: the published and draft programs, then the program of each
	 * saved slot in any other status, once; each with its label and whether it is
	 * public. The ID of a slot that is not a program (no post, or a post of another
	 * type) is listed last as deleted (K106, ADR 0062); a non-numeric one adds nothing.
	 */
	public function test_station_programs_for_select() {
		$morning  = $this->factory_rpp->program( 'Morning Show' );
		$draft    = $this->factory_rpp->program( 'Draft Show', array(), 'draft' );
		$locked   = $this->password_protected( $this->factory_rpp->program( 'Locked Show' ) );
		$pending  = $this->factory_rpp->program( 'Pending Show', array(), 'pending' );
		$private  = $this->factory_rpp->program( 'Private Show', array(), 'private' );
		$trashed  = $this->factory_rpp->program( 'Trashed Show', array(), 'trash' );
		$future   = $this->factory_rpp->program( 'Future Show' );
		$unused   = $this->factory_rpp->program( 'Unused Pending', array(), 'pending' );
		$page     = $this->factory_rpp->page( 'Some Page' );
		$schedule = array();
		foreach ( array( $trashed, $private, $future, $pending, $pending, $page, 999999, 'x' ) as $i => $id ) {
			$schedule[] = array(
				'program_id' => $id,
				'start'      => sprintf( '%02d:00', $i ),
				'end'        => sprintf( '%02d:30', $i ),
			);
		}
		$station = $this->factory_rpp->station( 'Test FM', array( 'schedule' => array( 'monday' => $schedule ) ) );
		wp_update_post(
			array(
				'ID'            => $future,
				'post_status'   => 'future',
				'post_date'     => '2099-01-01 00:00:00',
				'post_date_gmt' => '2099-01-01 00:00:00',
			)
		);
		$this->assertSame( 'pending', get_post_status( $unused ) );

		$this->assertSame(
			array(
				$this->option( $draft, 'Draft Show', 'Draft Show (Draft)', false ),
				$this->option( $locked, 'Locked Show', 'Locked Show (Password protected)', false ),
				$this->option( $morning, 'Morning Show', 'Morning Show', true ),
				$this->option( $trashed, 'Trashed Show', 'Trashed Show (Trash)', false ),
				$this->option( $private, 'Private Show', 'Private Show (Private)', false ),
				$this->option( $future, 'Future Show', 'Future Show (Scheduled)', false ),
				$this->option( $pending, 'Pending Show', 'Pending Show (Pending)', false ),
				$this->option( $page, 'Radio Show #' . $page . ' (Deleted)', 'Radio Show #' . $page . ' (Deleted)', false ),
				$this->option( 999999, 'Radio Show #999999 (Deleted)', 'Radio Show #999999 (Deleted)', false ),
			),
			radplapag_get_station_programs_for_select( $station )
		);
		$this->assertSame(
			array(
				$this->option( $draft, 'Draft Show', 'Draft Show (Draft)', false ),
				$this->option( $locked, 'Locked Show', 'Locked Show (Password protected)', false ),
				$this->option( $morning, 'Morning Show', 'Morning Show', true ),
			),
			radplapag_get_station_programs_for_select( 0 )
		);
	}

	/**
	 * Slots print sorted by start but keep their array index in the field names, and
	 * the rerun checkbox is checked.
	 */
	public function test_schedule_box_sorts_slots_by_start_keeping_indexes() {
		$morning = $this->factory_rpp->program( 'Morning Show' );
		$night   = $this->factory_rpp->program( 'Night Owl' );
		$station = $this->factory_rpp->station(
			'Test FM',
			array(
				'schedule' => array(
					'monday' => array(
						array(
							'program_id' => $night,
							'start'      => '22:00',
							'end'        => '02:00',
							'is_rerun'   => true,
						),
						array(
							'program_id' => $morning,
							'start'      => '07:00',
							'end'        => '10:00',
						),
					),
				),
			)
		);

		$html = $this->render( 'radplapag_render_station_schedule_meta_box', $station );

		preg_match_all( '/data-program-index="(\d+)"/', $html, $m );
		$this->assertSame( array( '1', '0' ), $m[1] );
		$this->assertStringContainsString( 'name="radplapag_station_schedule[monday][0][is_rerun]" value="1"  checked=\'checked\'', $html );
		$this->assertStringContainsString( 'name="radplapag_station_schedule[monday][1][is_rerun]" value="1"  class', $html );
	}

	/**
	 * The program box: a nonce for `radplapag_program_meta` that verifies, the values,
	 * the maxlength of both descriptions and the logo preview.
	 */
	public function test_program_box() {
		$logo    = $this->factory_rpp->image( 'show-logo' );
		$program = $this->factory_rpp->program(
			'Morning Show',
			array(
				'description'          => 'News & talk',
				'extended_description' => "Line one\nLine \"two\" & more",
				'logo_id'              => $logo,
			)
		);

		$html = $this->render( 'radplapag_render_program_meta_boxes', $program );

		$this->assertSame( 1, preg_match( '/name="radplapag_program_meta_nonce" value="([^"]+)"/', $html, $m ) );
		$this->assertSame( 1, wp_verify_nonce( $m[1], 'radplapag_program_meta' ) );
		$this->assertStringContainsString( 'name="radplapag_program_description" value="News &amp; talk" class="large-text radplapag-field-input" maxlength="256"', $html );
		$this->assertStringContainsString( 'maxlength="512">Line one' . "\n" . 'Line &quot;two&quot; &amp; more</textarea>', $html );
		$this->assertStringContainsString( 'name="radplapag_program_logo_id" value="' . $logo . '"', $html );
		$this->assertStringContainsString( '<img src="', $html );
		$this->assertStringNotContainsString( 'display:none', $html );
	}

	/**
	 * A program without meta: empty fields, logo 0, no preview, remove button hidden.
	 */
	public function test_program_box_defaults() {
		$html = $this->render( 'radplapag_render_program_meta_boxes', $this->factory_rpp->program( 'Morning Show' ) );

		$this->assertStringContainsString( 'name="radplapag_program_description" value=""', $html );
		$this->assertStringContainsString( 'maxlength="512"></textarea>', $html );
		$this->assertStringContainsString( 'name="radplapag_program_logo_id" value="0"', $html );
		$this->assertStringNotContainsString( '<img', $html );
		$this->assertStringContainsString( ' style="display:none;"', $html );
	}

	/**
	 * The three station boxes inside `<form id="post">`, as on post.php, normalized and
	 * written to tests/fixtures/admin/station-meta-box.html for the admin JS tests.
	 * IDs are replaced with fixed numbers (listed in the header comment) so the JS
	 * sees numeric IDs.
	 */
	public function test_station_meta_box_fixture() {
		$main    = $this->factory_rpp->page( 'Main Player' );
		$other   = $this->factory_rpp->page( 'Other Player' );
		$free    = $this->factory_rpp->page( 'Free Page' );
		$morning = $this->factory_rpp->program( 'Morning Show' );
		$night   = $this->factory_rpp->program( 'Night Owl' );
		$draft   = $this->factory_rpp->program( 'Draft Show', array(), 'draft' );
		$logo    = $this->factory_rpp->image( 'logo' );
		$bg      = $this->factory_rpp->image( 'background' );
		$intro   = $this->factory_rpp->audio( 'intro' );
		$this->factory_rpp->station( 'Other FM', array( 'player_page' => $other ) );
		$station = $this->factory_rpp->station(
			'Test FM',
			array(
				'player_page'            => $main,
				'stream_url'             => 'https://stream.example.test/live.mp3',
				'theme_color'            => 'blue',
				'visualizer'             => 'bars',
				'static_animation'       => 'scanner',
				'static_animation_color' => 'pink',
				'logo_id'                => $logo,
				'background_id'          => $bg,
				'intro_audio_id'         => $intro,
				'schedule'               => array(
					'monday'    => array(
						array(
							'program_id' => $night,
							'start'      => '22:00',
							'end'        => '02:00',
						),
						array(
							'program_id' => $morning,
							'start'      => '07:00',
							'end'        => '10:00',
						),
					),
					'wednesday' => array(
						array(
							'program_id' => $morning,
							'start'      => '07:00',
							'end'        => '10:00',
							'is_rerun'   => true,
						),
					),
				),
			)
		);

		$ids = array(
			$main    => '101',
			$other   => '102',
			$free    => '103',
			$morning => '201',
			$night   => '202',
			$draft   => '203',
			$station => '301',
			$logo    => '401',
			$bg      => '402',
			$intro   => '403',
		);

		// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Test request.
		$_SERVER['REQUEST_URI'] = '/wp-admin/post.php?post=' . $station . '&action=edit';

		$form = '<form id="post">' . "\n"
			. $this->render( 'radplapag_render_station_details_meta_box', $station )
			. $this->render( 'radplapag_render_station_schedule_meta_box', $station )
			. $this->render( 'radplapag_render_station_seo_meta_box', $station )
			. '</form>' . "\n";
		$form = preg_replace( '/(name="radplapag_station_meta_nonce" value=")[^"]+/', '$1{{NONCE}}', $form );

		// The header goes in after the IDs are normalized: its numbers are already the
		// fixture ones, and a real ID that matches one of them would rewrite it.
		$html = '<!-- Written by tests/php/integration/Admin/AdminScreensTest.php (test_station_meta_box_fixture); do not edit by hand.' . "\n"
			. '     Pages: 101 Main Player (this station), 102 Other Player (Other FM), 103 Free Page.' . "\n"
			. '     Programs: 201 Morning Show, 202 Night Owl, 203 Draft Show (draft). Station: 301 Test FM.' . "\n"
			. '     Attachments: 401 logo, 402 background, 403 intro (audio). -->' . "\n"
			. Snapshot::normalize( $form, $ids );

		Snapshot::assert_matches_file( $this, dirname( __DIR__, 3 ) . '/fixtures/admin/station-meta-box.html', $html );
	}

	/**
	 * Version: of the plugin header, which the admin assets are enqueued with.
	 *
	 * @return string
	 */
	private function plugin_version() {
		return get_file_data( RADPLAPAG_PLUGIN_FILE, array( 'Version' => 'Version' ) )['Version'];
	}

	/**
	 * Output of a meta box render callback.
	 *
	 * @param callable $callback Render callback.
	 * @param int      $post_id  Post ID.
	 * @return string
	 */
	private function render( $callback, $post_id ) {
		ob_start();
		call_user_func( $callback, get_post( $post_id ) );

		return ob_get_clean();
	}

	/**
	 * Station with one Monday slot of the given program, 07:00 to 10:00.
	 *
	 * @param int $program Program post ID.
	 * @return int Station post ID.
	 */
	private function station_with_slot( $program ) {
		return $this->factory_rpp->station(
			'Test FM',
			array(
				'schedule' => array(
					'monday' => array(
						array(
							'program_id' => $program,
							'start'      => '07:00',
							'end'        => '10:00',
						),
					),
				),
			)
		);
	}

	/**
	 * Sets a password on a post.
	 *
	 * @param int $post_id Post ID.
	 * @return int The same post ID.
	 */
	private function password_protected( $post_id ) {
		wp_update_post(
			array(
				'ID'            => $post_id,
				'post_password' => 'secret',
			)
		);

		return $post_id;
	}

	/**
	 * An entry of radplapag_get_station_programs_for_select().
	 *
	 * @param int    $id     Program post ID.
	 * @param string $name   Program title.
	 * @param string $label  Option text.
	 * @param bool   $is_public Whether the program is public.
	 * @return array{id: int, name: string, label: string, public: bool}
	 */
	private function option( $id, $name, $label, $is_public ) {
		return array(
			'id'     => $id,
			'name'   => $name,
			'label'  => $label,
			'public' => $is_public,
		);
	}

	/**
	 * HTML of the select with the given name.
	 *
	 * @param string $html Meta box HTML.
	 * @param string $name Select name.
	 * @return string
	 */
	private function select( $html, $name ) {
		$this->assertSame( 1, preg_match( '#<select name="' . preg_quote( $name, '#' ) . '".*?</select>#s', $html, $m ), $name );

		return $m[0];
	}

	/**
	 * Values of the selected options of a select.
	 *
	 * @param string $html Meta box HTML.
	 * @param string $name Select name.
	 * @return string[]
	 */
	private function selected( $html, $name ) {
		preg_match_all( '#<option value="([^"]*)"\s+selected=\'selected\'#', $this->select( $html, $name ), $m );

		return $m[1];
	}
}
