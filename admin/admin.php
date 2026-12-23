<?php
/**
 * Admin bootstrap: hooks and module loading.
 *
 * @package radio-player-page
 * @since 1.0.0
 */

defined( 'ABSPATH' ) || exit;

/**
 * Enqueues styles and station script only on station/program CPT screens.
 *
 * The station script (station-admin.js) loads only on radplapag_station (new/edit);
 * program-admin.js loads only on radplapag_program (see radplapag-program-cpt.php).
 *
 * @since 2.0.1
 * @since 3.3.0 Split: station-admin.js on station screen only; CSS on station + program.
 * @since 3.6.0 Registers stream-rules.js and localizes the "Test stream" AJAX URL and nonce.
 * @since 3.8.0 Registers seo-rules.js and localizes the site name for the SEO placeholders (ADR 0086).
 * @since 3.9.0 program-admin.js depends on wp-mediaelement and its style is enqueued (ADR 0100).
 *
 * @param string $hook_suffix Current admin page (e.g. post-new.php, post.php).
 * @return void
 */
function radplapag_admin_scripts( $hook_suffix ) { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.Found -- Signature fixed by admin_enqueue_scripts (SPEC.md §3.4).
	$screen     = get_current_screen();
	$is_station = $screen && isset( $screen->id ) && 'radplapag_station' === $screen->id;
	$is_program = $screen && isset( $screen->id ) && 'radplapag_program' === $screen->id;
	if ( ! $is_station && ! $is_program ) {
		return;
	}

	$admin_url = plugin_dir_url( __FILE__ );
	wp_enqueue_style(
		'radplapag-admin',
		$admin_url . 'css/admin.css',
		array(),
		'3.10.0'
	);

	if ( $is_station ) {
		wp_enqueue_media();
		wp_register_script(
			'radplapag-schedule-rules',
			$admin_url . 'js/schedule-rules.js',
			array(),
			'3.10.0',
			true
		);
		wp_register_script(
			'radplapag-stream-rules',
			$admin_url . 'js/stream-rules.js',
			array(),
			'3.10.0',
			true
		);
		wp_register_script(
			'radplapag-seo-rules',
			$admin_url . 'js/seo-rules.js',
			array(),
			'3.10.0',
			true
		);
		wp_enqueue_script(
			'radplapag-station-admin',
			$admin_url . 'js/station-admin.js',
			array( 'jquery', 'media-editor', 'radplapag-schedule-rules', 'radplapag-stream-rules', 'radplapag-seo-rules' ),
			'3.10.0',
			true
		);
		$post_id = filter_input( INPUT_GET, 'post', FILTER_SANITIZE_NUMBER_INT );
		$post_id = $post_id ? absint( $post_id ) : 0;
		wp_localize_script(
			'radplapag-station-admin',
			'radplapagAdmin',
			array_merge(
				radplapag_get_admin_strings(),
				array(
					'programs'            => function_exists( 'radplapag_get_station_programs_for_select' )
						? radplapag_get_station_programs_for_select( $post_id )
						: array(),
					'assignedPlayerPages' => function_exists( 'radplapag_get_player_pages_assigned_to_other_stations' )
						? radplapag_get_player_pages_assigned_to_other_stations( $post_id )
						: array(),
					// The fallback of the SEO placeholders, decoded once as on the player page (ADR 0086).
					'seo'                 => array(
						'siteName' => html_entity_decode( get_bloginfo( 'name' ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
					),
					// "Test stream" (spec 0018, ADR 0064).
					'probe'               => array(
						'ajaxUrl' => admin_url( 'admin-ajax.php' ),
						'nonce'   => wp_create_nonce( 'radplapag_probe_stream' ),
					),
				)
			)
		);
		// The welcome audio preview is a core MediaElement player (ADR 0100).
		wp_enqueue_style( 'wp-mediaelement' );
		wp_enqueue_script(
			'radplapag-program-admin',
			$admin_url . 'js/program-admin.js',
			array( 'jquery', 'media-editor', 'wp-mediaelement' ),
			'3.10.0',
			true
		);
	}
}
add_action( 'admin_enqueue_scripts', 'radplapag_admin_scripts', 10, 1 );

/**
 * Adds the RPP top-level menu; Stations and Programs CPTs attach under it.
 *
 * Parent slug is 'radplapag'. WordPress replaces the parent link with the first submenu
 * (Stations list) so clicking RPP goes to the stations list. Duplicate first submenu
 * removed. Submenus: Stations, Programs and What's New (admin/whats-new.php).
 *
 * @since 1.0.0
 * @since 3.3.0 RPP menu only; Settings → Radio Player Page removed (CPT-only).
 * @since 3.9.0 What's New is the third submenu (ADR 0115).
 *
 * @return void
 */
function radplapag_admin_menu() {
	add_menu_page(
		__( 'Radio Stations', 'radio-player-page' ),
		__( 'RPP', 'radio-player-page' ),
		'manage_options',
		'radplapag',
		'radplapag_menu_redirect_to_stations',
		'dashicons-microphone',
		30
	);
}
add_action( 'admin_menu', 'radplapag_admin_menu', 5 );

/**
 * Removes the duplicate first submenu "RPP" (admin.php?page=radplapag), leaving Stations, Programs and What's New.
 *
 * Runs at priority 99 so it runs after CPTs have added their submenus under radplapag.
 *
 * @since 3.3.0
 * @return void
 */
function radplapag_remove_duplicate_rpp_submenu() {
	remove_submenu_page( 'radplapag', 'radplapag' );
}
add_action( 'admin_menu', 'radplapag_remove_duplicate_rpp_submenu', 99 );

/**
 * Redirects to the Stations list when opening admin.php?page=radplapag directly (e.g. bookmark).
 *
 * @since 3.3.0
 * @return void
 */
function radplapag_menu_redirect_to_stations() {
	wp_safe_redirect( admin_url( 'edit.php?post_type=radplapag_station' ) );
	exit;
}

/**
 * Probes a stream URL from the server for the "Test stream" button (AJAX).
 *
 * Checks the radplapag_probe_stream nonce and manage_options before reading the
 * URL; only then does it request anything, and only the URL given, its Icecast
 * status-json.xsl and its https variant. The report never carries a body.
 *
 * @since 3.6.0 Delegates to RadioPlayerPage\WP\Stream_Probe (ADR 0064).
 * @return void
 */
function radplapag_ajax_probe_stream() {
	check_ajax_referer( 'radplapag_probe_stream' );
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_send_json_error( null, 403 );
	}
	$url = isset( $_POST['url'] ) ? esc_url_raw( wp_unslash( $_POST['url'] ), array( 'http', 'https' ) ) : '';
	if ( '' === $url ) {
		wp_send_json_error( null, 400 );
	}
	wp_send_json_success( RadioPlayerPage\WP\Stream_Probe::probe( $url ) );
}
add_action( 'wp_ajax_radplapag_probe_stream', 'radplapag_ajax_probe_stream' );

$radplapag_admin_dir = plugin_dir_path( __FILE__ );
require_once $radplapag_admin_dir . 'admin-strings.php';
require_once $radplapag_admin_dir . 'whats-new.php';
