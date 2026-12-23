<?php
/**
 * E2E seeder for Radio Player Page (spec 0002, phase 2).
 *
 * Creates one page + station per e2e variant (MP3, live, cut, HLS, DASH, no
 * CORS, intro, each visualizer, minimal, entities, always on air, rotation), the pages the plugin
 * must not intercept, two pages with the three blocks (the MP3 grid, and
 * the always-on-air station so that now-playing always renders) and one with a
 * schedule block saved without stationId. Every post it creates carries
 * its own tag, so a run first removes everything the previous run created.
 * scripts/fixtures/seed.php (the dev station) is left alone.
 *
 * Prints a JSON object on stdout: { "urls": { key: url }, "ids": { id: name } }.
 *
 * Usage: wp eval-file tests/e2e/fixtures/seed-e2e.php <media-origin> <media-nocors-origin>
 *
 * @package radio-player-page
 */

defined( 'ABSPATH' ) || exit;

if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
	exit( 1 );
}

if ( ! function_exists( 'radplapag_sanitize_station_schedule' ) ) {
	WP_CLI::error( 'Radio Player Page is not active.' );
}

define( 'RADPLAPAG_E2E_META', '_radplapag_e2e_batch' );
define( 'RADPLAPAG_E2E_TAG', 'radplapag-e2e-fixtures' );

/**
 * Collects the URLs and the ID → name map printed at the end.
 *
 * @param string|null $key  URL key, or null to read the collected data.
 * @param string|null $url  URL to record under $key.
 * @param int|null    $id   Post ID to name.
 * @param string|null $name Stable name for $id.
 * @return array{urls: array<string, string>, ids: array<string, string>} The collected data.
 */
function radplapag_e2e_record( $key = null, $url = null, $id = null, $name = null ) {
	static $data = array(
		'urls' => array(),
		'ids'  => array(),
	);

	if ( null !== $key && null !== $url ) {
		$data['urls'][ $key ] = $url;
	}
	if ( null !== $id && null !== $name ) {
		$data['ids'][ (string) $id ] = $name;
	}

	return $data;
}

/**
 * Inserts a tagged post and records its ID under a stable name.
 *
 * @param array  $postarr wp_insert_post() arguments.
 * @param string $name    Stable name for the ID map.
 * @return int Post ID.
 */
function radplapag_e2e_insert( array $postarr, $name ) {
	$post_id = wp_insert_post(
		array_merge( array( 'post_status' => 'publish' ), $postarr ),
		true
	);

	if ( is_wp_error( $post_id ) ) {
		WP_CLI::error( "Could not create {$name}: " . $post_id->get_error_message() );
	}

	update_post_meta( $post_id, RADPLAPAG_E2E_META, RADPLAPAG_E2E_TAG );
	radplapag_e2e_record( null, null, $post_id, $name );

	return $post_id;
}

/**
 * Removes every post, page, CPT entry and attachment of the previous run.
 *
 * @return void
 */
function radplapag_e2e_reset() {
	$previous_ids = get_posts(
		array(
			'post_type'   => array( 'post', 'page', 'radplapag_station', 'radplapag_program', 'attachment' ),
			'post_status' => 'any',
			'numberposts' => -1,
			'fields'      => 'ids',
			'meta_key'    => RADPLAPAG_E2E_META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Seeder, run once per e2e suite.
			'meta_value'  => RADPLAPAG_E2E_TAG, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- Seeder, run once per e2e suite.
		)
	);

	foreach ( $previous_ids as $previous_id ) {
		wp_delete_post( $previous_id, true );
	}
}

/**
 * Uploads a local file to the media library without consuming it.
 *
 * @param string $path Absolute path of the file.
 * @param string $name Stable name for the ID map.
 * @return int Attachment ID.
 */
function radplapag_e2e_sideload( $path, $name ) {
	require_once ABSPATH . 'wp-admin/includes/image.php';
	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/media.php';

	if ( ! file_exists( $path ) ) {
		WP_CLI::error( "Fixture file not found: {$path}" );
	}

	// media_handle_sideload() moves its tmp_name: hand it a copy.
	$tmp_copy = wp_tempnam( basename( $path ) );
	copy( $path, $tmp_copy );

	$attachment_id = media_handle_sideload(
		array(
			'name'     => basename( $path ),
			'tmp_name' => $tmp_copy,
		),
		0,
		$name
	);

	if ( is_wp_error( $attachment_id ) ) {
		WP_CLI::error( "Upload failed for {$name}: " . $attachment_id->get_error_message() );
	}

	update_post_meta( $attachment_id, RADPLAPAG_E2E_META, RADPLAPAG_E2E_TAG );
	radplapag_e2e_record( null, null, $attachment_id, $name );

	return $attachment_id;
}

/**
 * Creates an MP3 attachment with no file whose URL (its GUID) is $url.
 *
 * @param string $url  Remote URL that wp_get_attachment_url() returns.
 * @param string $name Stable name for the ID map.
 * @return int Attachment ID.
 */
function radplapag_e2e_remote_audio( $url, $name ) {
	$attachment_id = wp_insert_attachment(
		array(
			'post_title'     => $name,
			'post_mime_type' => 'audio/mpeg',
			'post_status'    => 'inherit',
			'guid'           => $url,
		)
	);

	if ( ! $attachment_id ) {
		WP_CLI::error( "Could not create {$name}." );
	}

	update_post_meta( $attachment_id, RADPLAPAG_E2E_META, RADPLAPAG_E2E_TAG );
	radplapag_e2e_record( null, null, $attachment_id, $name );

	return $attachment_id;
}

/**
 * Creates the grid programs of docs/known-issues.md (A, B, C, D, E, G, H).
 *
 * H has no extended description (C6).
 *
 * @param int $logo_id Attachment ID for the program logos.
 * @return array<string, int> Program IDs by letter.
 */
function radplapag_e2e_programs( $logo_id ) {
	$ids = array();

	foreach ( array( 'A', 'B', 'C', 'D', 'E', 'G', 'H' ) as $letter ) {
		$program_id = radplapag_e2e_insert(
			array(
				'post_type'  => 'radplapag_program',
				'post_title' => "E2E Program {$letter}",
			),
			"program-{$letter}"
		);

		update_post_meta( $program_id, 'radplapag_program_description', "Program {$letter} description." );
		if ( 'H' !== $letter ) {
			update_post_meta( $program_id, 'radplapag_program_extended_description', "Program {$letter} extended description." );
		}
		update_post_meta( $program_id, 'radplapag_program_logo_id', $logo_id );

		$ids[ $letter ] = $program_id;
	}

	return $ids;
}

/**
 * Builds the grid of docs/known-issues.md, validated by the plugin.
 *
 * @param array<string, int> $programs Program IDs by letter.
 * @return string Schedule meta value (JSON).
 */
function radplapag_e2e_schedule( array $programs ) {
	$slot = function ( $letter, $start, $end, $is_rerun = false ) use ( $programs ) {
		return array(
			'program_id' => $programs[ $letter ],
			'start'      => $start,
			'end'        => $end,
			'is_rerun'   => $is_rerun,
		);
	};

	$schedule = radplapag_sanitize_station_schedule(
		array(
			'monday'    => array(
				$slot( 'A', '06:00', '10:00' ),
				$slot( 'B', '10:00', '14:00', true ),
				$slot( 'C', '22:00', '02:00' ),
			),
			'tuesday'   => array( $slot( 'D', '02:00', '04:00' ) ),
			'wednesday' => array( $slot( 'H', '00:05', '01:00' ) ),
			'saturday'  => array( $slot( 'G', '23:00', '23:50' ) ),
			'sunday'    => array( $slot( 'E', '23:55', '00:30' ) ),
		)
	);

	if ( is_wp_error( $schedule ) ) {
		WP_CLI::error( 'Schedule validation failed: ' . $schedule->get_error_message() );
	}

	return wp_json_encode( $schedule );
}

/**
 * Builds a grid with one 24-hour slot of Program A on each day (`start ==
 * end`, which the server accepts, C3), so a program is always on air by the
 * real clock (audit 4.5, gap of ADR 0023).
 *
 * @param array<string, int> $programs Program IDs by letter.
 * @return string Schedule meta value (JSON).
 */
function radplapag_e2e_always_on_air_schedule( array $programs ) {
	$days = array();
	foreach ( array( 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday' ) as $day ) {
		$days[ $day ] = array(
			array(
				'program_id' => $programs['A'],
				'start'      => '00:00',
				'end'        => '00:00',
				'is_rerun'   => false,
			),
		);
	}

	$schedule = radplapag_sanitize_station_schedule( $days );

	if ( is_wp_error( $schedule ) ) {
		WP_CLI::error( 'Schedule validation failed: ' . $schedule->get_error_message() );
	}

	return wp_json_encode( $schedule );
}

/**
 * Builds a grid of 10-minute slots that alternate Programs A and B all week, so
 * by the real clock a program is always on air and the next one always starts
 * within the 10 minutes of "Up Next" (spec 0043, A5).
 *
 * @param array<string, int> $programs Program IDs by letter.
 * @return string Schedule meta value (JSON).
 */
function radplapag_e2e_rotation_schedule( array $programs ) {
	$slots = array();
	for ( $i = 0; $i < 144; $i++ ) {
		$start   = $i * 10;
		$end     = ( $start + 10 ) % 1440;
		$slots[] = array(
			'program_id' => $programs[ 0 === $i % 2 ? 'A' : 'B' ],
			'start'      => sprintf( '%02d:%02d', intdiv( $start, 60 ), $start % 60 ),
			'end'        => sprintf( '%02d:%02d', intdiv( $end, 60 ), $end % 60 ),
			'is_rerun'   => false,
		);
	}

	$days = array();
	foreach ( array( 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday' ) as $day ) {
		$days[ $day ] = $slots;
	}

	$schedule = radplapag_sanitize_station_schedule( $days );

	if ( is_wp_error( $schedule ) ) {
		WP_CLI::error( 'Schedule validation failed: ' . $schedule->get_error_message() );
	}

	return wp_json_encode( $schedule );
}

/**
 * Creates a station assigned to $page_id.
 *
 * @param string $title   Station title.
 * @param string $name    Stable name for the ID map.
 * @param int    $page_id Player page ID.
 * @param array  $meta    Station meta (without the radplapag_station_ prefix).
 * @return int Station ID.
 */
function radplapag_e2e_station( $title, $name, $page_id, array $meta ) {
	$station_id = radplapag_e2e_insert(
		array(
			'post_type'  => 'radplapag_station',
			'post_title' => $title,
		),
		$name
	);

	$meta['player_page'] = $page_id;
	foreach ( $meta as $key => $value ) {
		update_post_meta( $station_id, "radplapag_station_{$key}", $value );
	}

	return $station_id;
}

/**
 * Seeds the e2e site.
 *
 * @param string $media           Origin of the media server with CORS.
 * @param string $media_nocors    Origin of the media server without CORS.
 * @param string $media_icy       Origin of the media server with readable ICY (spec 0020).
 * @param string $media_shoutcast Origin of the Shoutcast-like media server (spec 0020).
 * @return void
 */
function radplapag_e2e_seed( $media, $media_nocors, $media_icy, $media_shoutcast ) {
	global $wpdb;

	radplapag_e2e_reset();

	// Fixed, without DST: timezoneOffset is 5.5 all year and timezone is Asia/Kolkata (C9).
	update_option( 'timezone_string', 'Asia/Kolkata' );
	// The admin bar would load the avatar from gravatar.com (no internet in e2e).
	update_option( 'show_avatars', 0 );
	// Every seeded station on one page of the admin list (smoke.spec.ts counts them).
	update_user_meta( (int) get_user_by( 'login', 'admin' )->ID, 'edit_radplapag_station_per_page', 50 );
	// The survey starts 48 h after this mark (ADR 0080): with it at seeding time, the admin
	// e2e never see the notice or the line. survey-notice.spec.ts moves it back.
	update_option( 'radplapag_survey_since', time(), true );
	delete_user_meta( (int) get_user_by( 'login', 'admin' )->ID, 'radplapag_survey_dismissed' );

	$plugin_dir = dirname( __DIR__, 3 );
	$artwork_id = radplapag_e2e_sideload( $plugin_dir . '/scripts/fixtures/assets/station-artwork.jpg', 'attachment-artwork' );
	$intro_id   = radplapag_e2e_sideload( $plugin_dir . '/tests/fixtures/audio/intro.mp3', 'attachment-intro' );
	$broken_id  = radplapag_e2e_remote_audio( "{$media}/broken-intro.mp3", 'attachment-broken-intro' );
	$nocors_id  = radplapag_e2e_remote_audio( "{$media_nocors}/intro.mp3", 'attachment-nocors-intro' );
	$programs   = radplapag_e2e_programs( $artwork_id );

	$variants = array(
		'mp3'            => array(
			'title' => 'E2E MP3',
			'meta'  => array(
				'stream_url'    => "{$media}/tone.mp3",
				'theme_color'   => 'blue',
				'visualizer'    => 'bars',
				'logo_id'       => $artwork_id,
				'background_id' => $artwork_id,
				'schedule'      => radplapag_e2e_schedule( $programs ),
			),
		),
		'live'           => array(
			'title' => 'E2E Live',
			'meta'  => array( 'stream_url' => "{$media}/live.mp3" ),
		),
		'cut'            => array(
			'title' => 'E2E Cut',
			'meta'  => array( 'stream_url' => "{$media}/cut.mp3" ),
		),
		'hls'            => array(
			'title' => 'E2E HLS',
			'meta'  => array( 'stream_url' => "{$media}/hls/index.m3u8" ),
		),
		'dash'           => array(
			'title' => 'E2E DASH',
			'meta'  => array( 'stream_url' => "{$media}/dash/manifest.mpd" ),
		),
		'ogg'            => array(
			'title' => 'E2E OGG',
			'meta'  => array( 'stream_url' => "{$media}/tone.ogg" ),
		),
		'nocors-mp3'     => array(
			'title' => 'E2E No CORS MP3',
			'meta'  => array( 'stream_url' => "{$media_nocors}/tone.mp3" ),
		),
		'nocors-hls'     => array(
			'title' => 'E2E No CORS HLS',
			'meta'  => array( 'stream_url' => "{$media_nocors}/hls/index.m3u8" ),
		),
		'nocors-dash'    => array(
			'title' => 'E2E No CORS DASH',
			'meta'  => array( 'stream_url' => "{$media_nocors}/dash/manifest.mpd" ),
		),
		'nocors-intro'   => array(
			'title' => 'E2E No CORS Intro',
			'meta'  => array(
				'stream_url'     => "{$media_nocors}/live.mp3",
				'intro_audio_id' => $nocors_id,
			),
		),
		'broken-mp3'     => array(
			'title' => 'E2E Broken MP3',
			'meta'  => array( 'stream_url' => "{$media}/missing.mp3" ),
		),
		// ADR 0065: the HTTP status that hls.js gives, for the error reason of administrators.
		'broken-hls'     => array(
			'title' => 'E2E Broken HLS',
			'meta'  => array( 'stream_url' => "{$media}/missing/index.m3u8" ),
		),
		'intro'          => array(
			'title' => 'E2E Intro',
			'meta'  => array(
				'stream_url'     => "{$media}/live.mp3",
				'intro_audio_id' => $intro_id,
			),
		),
		'broken-intro'   => array(
			'title' => 'E2E Broken Intro',
			'meta'  => array(
				'stream_url'     => "{$media}/live.mp3",
				'intro_audio_id' => $broken_id,
			),
		),
		'minimal'        => array(
			'title' => 'E2E Minimal <>&\'"',
			'meta'  => array( 'stream_url' => "{$media}/tone.mp3" ),
		),
		// K21: the title as kses leaves it for an author without unfiltered_html.
		'entities'       => array(
			'title'        => 'Rock & Roll',
			'stored_title' => 'Rock &amp; Roll',
			'meta'         => array( 'stream_url' => "{$media}/tone.mp3" ),
		),
		'always'         => array(
			'title' => 'E2E Always On Air',
			'meta'  => array(
				'stream_url' => "{$media}/tone.mp3",
				'schedule'   => radplapag_e2e_always_on_air_schedule( $programs ),
			),
		),
		// Spec 0043 (A5): always a program on air and "Up Next" for now-playing.
		'rotation'       => array(
			'title' => 'E2E Rotation',
			'meta'  => array(
				'stream_url' => "{$media}/tone.mp3",
				'schedule'   => radplapag_e2e_rotation_schedule( $programs ),
			),
		),
		// ADR 0054: the name hidden from view in the player (spec 0015, H7 and H8).
		'hidden-title'   => array(
			'title' => 'E2E Hidden Title',
			'meta'  => array(
				'stream_url' => "{$media}/tone.mp3",
				'logo_id'    => $artwork_id,
				'hide_title' => '1',
			),
		),
		// Spec 0016 (V1): neutral theme, logo and the grid, for the visual baseline.
		'layout'         => array(
			'title' => 'E2E Layout',
			'meta'  => array(
				'stream_url' => "{$media}/live.mp3",
				'logo_id'    => $artwork_id,
				'schedule'   => radplapag_e2e_schedule( $programs ),
			),
		),
		// Spec 0020 (A12, ADR 0068): the current song from each kind of server.
		'song-icecast'   => array(
			'title' => 'E2E Song Icecast',
			'meta'  => array(
				'stream_url' => "{$media}/live.mp3",
				'show_song'  => '1',
			),
		),
		'song-icy'       => array(
			'title' => 'E2E Song ICY',
			'meta'  => array(
				'stream_url' => "{$media_icy}/live.mp3",
				'show_song'  => '1',
			),
		),
		'song-shoutcast' => array(
			'title' => 'E2E Song Shoutcast',
			'meta'  => array(
				'stream_url' => "{$media_shoutcast}/live.mp3",
				'show_song'  => '1',
			),
		),
		'song-nocors'    => array(
			'title' => 'E2E Song No CORS',
			'meta'  => array(
				'stream_url' => "{$media_nocors}/live.mp3",
				'show_song'  => '1',
			),
		),
		'song-hls'       => array(
			'title' => 'E2E Song HLS',
			'meta'  => array(
				'stream_url' => "{$media}/hls-id3/index.m3u8",
				'show_song'  => '1',
			),
		),
		'song-off'       => array(
			'title' => 'E2E Song Off',
			'meta'  => array( 'stream_url' => "{$media_icy}/live.mp3" ),
		),
		// Spec 0034 (A5, ADR 0086): the SEO title and description, with markup characters.
		'seo'            => array(
			'title' => 'E2E SEO',
			'meta'  => array(
				'stream_url'      => "{$media}/tone.mp3",
				'seo_title'       => 'Rock & Roll "Live" | E2E SEO',
				'seo_description' => 'News & "music", all day.',
			),
		),
		// Spec 0033 (A11, ADR 0085): the link to the site home page, with a schedule for StreamInfo.
		'site-link'      => array(
			'title' => 'E2E Site Link',
			'meta'  => array(
				'stream_url'     => "{$media}/live.mp3",
				'logo_id'        => $artwork_id,
				'schedule'       => radplapag_e2e_always_on_air_schedule( $programs ),
				'show_site_link' => '1',
			),
		),
		// Pages the plugin must not intercept: their station is valid.
		'draft'          => array(
			'title'  => 'E2E Draft Page',
			'meta'   => array( 'stream_url' => "{$media}/tone.mp3" ),
			'status' => 'draft',
		),
		'password'       => array(
			'title'    => 'E2E Password Page',
			'meta'     => array( 'stream_url' => "{$media}/tone.mp3" ),
			'password' => 'e2e',
		),
		'not-a-page'     => array(
			'title'     => 'E2E Not A Page',
			'meta'      => array( 'stream_url' => "{$media}/tone.mp3" ),
			'post_type' => 'post',
		),
	);

	foreach ( array( 'oscilloscope', 'bars', 'particles', 'waterfall', 'amplitude-bars' ) as $visualizer ) {
		$variants[ "visualizer-{$visualizer}" ] = array(
			'title' => 'E2E Visualizer ' . ucfirst( $visualizer ),
			'meta'  => array(
				'stream_url' => "{$media}/live.mp3",
				'visualizer' => $visualizer,
			),
		);
	}

	// The new static animations, without CORS so that Chromium shows them too, each in a
	// color other than the default red (ADR 0120).
	foreach ( array(
		'sweep'   => 'green',
		'scanner' => 'blue',
	) as $animation => $color ) {
		$variants[ "static-{$animation}" ] = array(
			'title' => 'E2E Static ' . ucfirst( $animation ),
			'meta'  => array(
				'stream_url'             => "{$media_nocors}/tone.mp3",
				'static_animation'       => $animation,
				'static_animation_color' => $color,
			),
		);
	}

	foreach ( $variants as $key => $variant ) {
		$page_id    = radplapag_e2e_insert(
			array(
				'post_type'     => isset( $variant['post_type'] ) ? $variant['post_type'] : 'page',
				'post_title'    => $variant['title'],
				'post_status'   => isset( $variant['status'] ) ? $variant['status'] : 'publish',
				'post_password' => isset( $variant['password'] ) ? $variant['password'] : '',
			),
			"page-{$key}"
		);
		$station_id = radplapag_e2e_station( $variant['title'], "station-{$key}", $page_id, $variant['meta'] );
		if ( isset( $variant['stored_title'] ) ) {
			// Straight to the table: no save filter must touch the stored title.
			$wpdb->update( $wpdb->posts, array( 'post_title' => $variant['stored_title'] ), array( 'ID' => $station_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Seeder, run once per e2e suite.
			clean_post_cache( $station_id );
		}
		radplapag_e2e_record( $key, get_permalink( $page_id ) );
	}

	$no_station_id = radplapag_e2e_insert(
		array(
			'post_type'  => 'page',
			'post_title' => 'E2E No Station',
		),
		'page-no-station'
	);
	radplapag_e2e_record( 'no-station', get_permalink( $no_station_id ) );

	$blocks_pages = array(
		'blocks'           => array( 'E2E Blocks', 'station-mp3' ),
		'blocks-always-on' => array( 'E2E Blocks Always On Air', 'station-always' ),
	);
	foreach ( $blocks_pages as $key => list( $title, $station_name ) ) {
		// The blocks select their station by position in radplapag_get_stations().
		$station_id    = array_search( $station_name, radplapag_e2e_record()['ids'], true );
		$station_index = array_search( (int) $station_id, array_column( radplapag_get_stations(), 'id' ), true );
		$attributes    = wp_json_encode( array( 'stationIndex' => $station_index ) );

		$blocks_id = radplapag_e2e_insert(
			array(
				'post_type'    => 'page',
				'post_title'   => $title,
				'post_content' => "<!-- wp:radplapag/now-playing {$attributes} /-->\n\n"
					. "<!-- wp:radplapag/schedule {$attributes} /-->\n\n"
					. "<!-- wp:radplapag/programs-list {$attributes} /-->",
			),
			"page-{$key}"
		);
		radplapag_e2e_record( $key, get_permalink( $blocks_id ) );
	}

	// Pages with the player block (spec 0036): one per stream, one with two blocks, and
	// one in each named style («variant|style»; ADR 0099 and 0102). Without a class
	// the block is vertical.
	$player_block_pages = array(
		'player-block-live'       => array( 'live' ),
		'player-block-ogg'        => array( 'ogg' ),
		'player-block-hls'        => array( 'hls' ),
		'player-block-dash'       => array( 'dash' ),
		'player-block-cut'        => array( 'cut' ),
		'player-block-nocors-mp3' => array( 'nocors-mp3' ),
		'player-block-nocors-hls' => array( 'nocors-hls' ),
		'player-block-broken-mp3' => array( 'broken-mp3' ),
		'player-block-mp3'        => array( 'mp3' ),
		'player-block-two'        => array( 'live', 'hls' ),
		'player-block-vertical'   => array( 'mp3|vertical' ),
		'player-block-horizontal' => array( 'mp3|horizontal' ),
	);
	foreach ( $player_block_pages as $key => $variants_on_page ) {
		$content = array();
		foreach ( $variants_on_page as $variant_and_style ) {
			list( $variant, $style ) = explode( '|', $variant_and_style . '|' );
			$station_id              = array_search( "station-{$variant}", radplapag_e2e_record()['ids'], true );
			$attributes              = array( 'stationId' => (int) $station_id );
			if ( '' !== $style ) {
				$attributes['className'] = "is-style-{$style}";
			}
			$content[] = '<!-- wp:radplapag/player ' . wp_json_encode( $attributes ) . ' /-->';
		}

		$page_id = radplapag_e2e_insert(
			array(
				'post_type'    => 'page',
				'post_title'   => 'E2E ' . ucwords( str_replace( '-', ' ', $key ) ),
				'post_content' => implode( "\n\n", $content ),
			),
			"page-{$key}"
		);
		radplapag_e2e_record( $key, get_permalink( $page_id ) );
	}

	// A player block with the options of its panel: font size, text and
	// background colors and padding, as the editor saves them (A7, spec 0043).
	$options_attributes = array(
		'stationId' => (int) array_search( 'station-mp3', radplapag_e2e_record()['ids'], true ),
		'style'     => array(
			'typography' => array( 'fontSize' => '24px' ),
			'color'      => array(
				'text'       => '#1a1a1a',
				'background' => '#f0f0f0',
			),
			'spacing'    => array(
				'padding' => array(
					'top'    => '40px',
					'right'  => '40px',
					'bottom' => '40px',
					'left'   => '40px',
				),
			),
		),
	);
	$options_id         = radplapag_e2e_insert(
		array(
			'post_type'    => 'page',
			'post_title'   => 'E2E Player Block Options',
			'post_content' => '<!-- wp:radplapag/player ' . wp_json_encode( $options_attributes ) . ' /-->',
		),
		'page-player-block-options'
	);
	radplapag_e2e_record( 'player-block-options', get_permalink( $options_id ) );

	// The player block with the colors of the theme and with those of its panel
	// (ADR 0114): only a text color, only a background, a dark card in the
	// horizontal style and a dark chosen accent, which takes the white icon.
	$colors_attributes = array( 'stationId' => $options_attributes['stationId'] );
	$colors_id         = radplapag_e2e_insert(
		array(
			'post_type'    => 'page',
			'post_title'   => 'E2E Player Block Colors',
			'post_content' => '<!-- wp:radplapag/player ' . wp_json_encode( $colors_attributes + array( 'style' => array( 'color' => array( 'text' => '#1a1a1a' ) ) ) ) . " /-->\n\n"
				. '<!-- wp:radplapag/player ' . wp_json_encode( $colors_attributes + array( 'style' => array( 'color' => array( 'background' => '#f0f0f0' ) ) ) ) . " /-->\n\n"
				. '<!-- wp:radplapag/player ' . wp_json_encode(
					$colors_attributes + array(
						'className' => 'is-style-horizontal',
						'style'     => array(
							'color' => array(
								'text'       => '#ffffff',
								'background' => '#121212',
							),
						),
					)
				) . " /-->\n\n"
				. '<!-- wp:radplapag/player ' . wp_json_encode( $colors_attributes + array( 'accentColor' => '#1a237e' ) ) . ' /-->',
		),
		'page-player-block-colors'
	);
	radplapag_e2e_record( 'player-block-colors', get_permalink( $colors_id ) );

	// now-playing with a program on air and "Up Next": as inserted, with the
	// options of its panel, in the horizontal style (A7 and A10, spec 0043) and with
	// only a text or only a background color, as saved before the card.
	$rotation_attributes = array( 'stationId' => (int) array_search( 'station-rotation', radplapag_e2e_record()['ids'], true ) );
	$rotation_options    = $rotation_attributes + array( 'style' => $options_attributes['style'] );

	$rotation_options['style']['typography']['lineHeight'] = '2';

	$rotation_id = radplapag_e2e_insert(
		array(
			'post_type'    => 'page',
			'post_title'   => 'E2E Now Playing Layout',
			'post_content' => '<!-- wp:radplapag/now-playing ' . wp_json_encode( $rotation_attributes ) . " /-->\n\n"
				. '<!-- wp:radplapag/now-playing ' . wp_json_encode( $rotation_options ) . " /-->\n\n"
				. '<!-- wp:radplapag/now-playing ' . wp_json_encode( $rotation_attributes + array( 'className' => 'is-style-horizontal' ) ) . " /-->\n\n"
				. '<!-- wp:radplapag/now-playing ' . wp_json_encode( $rotation_attributes + array( 'style' => array( 'color' => array( 'text' => '#1a1a1a' ) ) ) ) . " /-->\n\n"
				. '<!-- wp:radplapag/now-playing ' . wp_json_encode( $rotation_attributes + array( 'style' => array( 'color' => array( 'background' => '#f0f0f0' ) ) ) ) . ' /-->',
		),
		'page-now-playing-layout'
	);
	radplapag_e2e_record( 'now-playing-layout', get_permalink( $rotation_id ) );

	// The «On Air» chip with a color of its own, in the player and in now-playing (A3, spec 0044).
	$on_air_color_id = radplapag_e2e_insert(
		array(
			'post_type'    => 'page',
			'post_title'   => 'E2E On Air Color',
			'post_content' => '<!-- wp:radplapag/player ' . wp_json_encode(
				array(
					'stationId'  => (int) array_search( 'station-always', radplapag_e2e_record()['ids'], true ),
					'onAirColor' => '#00e5ff',
				)
			) . " /-->\n\n"
				. '<!-- wp:radplapag/now-playing ' . wp_json_encode( $rotation_attributes + array( 'onAirColor' => '#00e5ff' ) ) . ' /-->',
		),
		'page-blocks-on-air-color'
	);
	radplapag_e2e_record( 'blocks-on-air-color', get_permalink( $on_air_color_id ) );

	// schedule and programs-list with a chip color that passes on the light
	// background of the theme (A3 and A6, spec 0044).
	$on_air_themed_attributes = array(
		'stationId'  => (int) array_search( 'station-always', radplapag_e2e_record()['ids'], true ),
		'onAirColor' => '#b71c1c',
	);
	$on_air_themed_id         = radplapag_e2e_insert(
		array(
			'post_type'    => 'page',
			'post_title'   => 'E2E On Air Color Themed',
			'post_content' => '<!-- wp:radplapag/schedule ' . wp_json_encode( $on_air_themed_attributes ) . " /-->\n\n"
				. '<!-- wp:radplapag/programs-list ' . wp_json_encode( $on_air_themed_attributes ) . ' /-->',
		),
		'page-blocks-on-air-color-themed'
	);
	radplapag_e2e_record( 'blocks-on-air-color-themed', get_permalink( $on_air_themed_id ) );

	// The four blocks with colors that are not six-digit hex: eight digits, rgb(),
	// hsl() and a name, as a theme palette can hold them (A4, spec 0049).
	$always_station   = (int) array_search( 'station-always', radplapag_e2e_record()['ids'], true );
	$color_formats_id = radplapag_e2e_insert(
		array(
			'post_type'    => 'page',
			'post_title'   => 'E2E Block Color Formats',
			'post_content' => '<!-- wp:radplapag/player ' . wp_json_encode(
				array(
					'stationId'   => $always_station,
					'accentColor' => '#000000bf',
					'onAirColor'  => '#00e5ffbf',
				)
			) . " /-->\n\n"
				. '<!-- wp:radplapag/now-playing ' . wp_json_encode( $rotation_attributes + array( 'onAirColor' => 'rgb(0 128 0)' ) ) . " /-->\n\n"
				. '<!-- wp:radplapag/schedule ' . wp_json_encode(
					array(
						'stationId'  => $always_station,
						'onAirColor' => 'hsl(120 100% 25%)',
					)
				) . " /-->\n\n"
				. '<!-- wp:radplapag/programs-list ' . wp_json_encode(
					array(
						'stationId'  => $always_station,
						'onAirColor' => 'navy',
					)
				) . ' /-->',
		),
		'page-blocks-color-formats'
	);
	radplapag_e2e_record( 'blocks-color-formats', get_permalink( $color_formats_id ) );

	// schedule with both descriptions: as inserted and with the options of its panel (A5, A7 and A11, spec 0043).
	$schedule_attributes = array(
		'stationId'               => (int) array_search( 'station-mp3', radplapag_e2e_record()['ids'], true ),
		'showExtendedDescription' => true,
	);
	$schedule_layout_id  = radplapag_e2e_insert(
		array(
			'post_type'    => 'page',
			'post_title'   => 'E2E Schedule Layout',
			'post_content' => '<!-- wp:radplapag/schedule ' . wp_json_encode( $schedule_attributes ) . " /-->\n\n"
				. '<!-- wp:radplapag/schedule ' . wp_json_encode( $schedule_attributes + array( 'style' => $options_attributes['style'] ) ) . ' /-->',
		),
		'page-schedule-layout'
	);
	radplapag_e2e_record( 'schedule-layout', get_permalink( $schedule_layout_id ) );

	// programs-list with images, descriptions and times: as inserted and with the options of its panel (A5 and A7, spec 0043).
	$programs_list_attributes = array( 'stationId' => $schedule_attributes['stationId'] );
	$programs_list_layout_id  = radplapag_e2e_insert(
		array(
			'post_type'    => 'page',
			'post_title'   => 'E2E Programs List Layout',
			'post_content' => '<!-- wp:radplapag/programs-list ' . wp_json_encode( $programs_list_attributes ) . " /-->\n\n"
				. '<!-- wp:radplapag/programs-list ' . wp_json_encode( $programs_list_attributes + array( 'style' => $options_attributes['style'] ) ) . ' /-->',
		),
		'page-programs-list-layout'
	);
	radplapag_e2e_record( 'programs-list-layout', get_permalink( $programs_list_layout_id ) );

	// A block saved before stationId existed: it follows its position (D2, spec 0013).
	$legacy_id = radplapag_e2e_insert(
		array(
			'post_type'    => 'page',
			'post_title'   => 'E2E Blocks Legacy',
			'post_content' => '<!-- wp:radplapag/schedule /-->',
		),
		'page-blocks-legacy'
	);
	radplapag_e2e_record( 'blocks-legacy', get_permalink( $legacy_id ) );

	WP_CLI::line( wp_json_encode( radplapag_e2e_record(), JSON_UNESCAPED_SLASHES ) );
}

radplapag_e2e_seed( $args[0], $args[1], $args[2], $args[3] );
