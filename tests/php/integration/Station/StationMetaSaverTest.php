<?php
/**
 * Tests of RadioPlayerPage\WP\Station_Meta_Saver.
 *
 * @package radio-player-page
 */

namespace RadioPlayerPage\Tests\Integration\Station;

use RadioPlayerPage\Tests\Integration\Support\Factory;
use RadioPlayerPage\WP\Station_Meta_Saver;
use WP_UnitTestCase;

/**
 * Pins the adapter of the station save with the fields already read from the form,
 * including the valid URL path that SaveStationMetaTest cannot reach in the CLI.
 */
final class StationMetaSaverTest extends WP_UnitTestCase {

	const URL_REQUIRED  = 'Streaming URL is required.';
	const PAGE_REQUIRED = 'Player Page is required. Please select a page.';
	const PAGE_TAKEN    = 'This Player Page is already assigned to another station. Please choose a different page.';

	/**
	 * Fixture factory.
	 *
	 * @var Factory
	 */
	private $factory_rpp;

	/**
	 * Station being saved.
	 *
	 * @var int
	 */
	private $station;

	/**
	 * Player page of the valid saves.
	 *
	 * @var int
	 */
	private $page;

	/**
	 * Creates the station and a page.
	 */
	public function set_up() {
		parent::set_up();

		$this->factory_rpp = new Factory();
		$this->station     = $this->factory_rpp->station( 'Station' );
		$this->page        = $this->factory_rpp->page( 'Page' );
	}

	/**
	 * A station meta value of the saved station.
	 *
	 * @param string $key Meta key without the `radplapag_station_` prefix.
	 * @return mixed
	 */
	private function meta( $key ) {
		return get_post_meta( $this->station, 'radplapag_station_' . $key, true );
	}

	/**
	 * The field errors transient of the station.
	 *
	 * @return mixed
	 */
	private function field_errors() {
		return get_transient( 'radplapag_station_field_errors_' . $this->station );
	}

	/**
	 * Saves with Station_Meta_Saver and records the meta keys written and the
	 * transients set or deleted, in order.
	 *
	 * @param array $input Fields of the save.
	 * @return string[]
	 */
	private function save_and_record_writes( array $input ) {
		$writes    = array();
		$meta_hook = static function ( $meta_id, $object_id, $meta_key ) use ( &$writes ) {
			$writes[] = current_filter() . ':' . $meta_key;
		};
		$transient = static function ( $name ) use ( &$writes ) {
			$writes[] = current_filter() . ':' . $name;
		};
		// WordPress 6.8 renamed `setted_transient` to `set_transient` and listening
		// to the old name raises a deprecation notice. The label stays the same.
		$set_hook = version_compare( get_bloginfo( 'version' ), '6.8', '>=' ) ? 'set_transient' : 'setted_transient';
		$set      = static function ( $name ) use ( &$writes ) {
			$writes[] = 'setted_transient:' . $name;
		};
		add_action( 'added_post_meta', $meta_hook, 10, 3 );
		add_action( 'updated_post_meta', $meta_hook, 10, 3 );
		add_action( $set_hook, $set );
		add_action( 'deleted_transient', $transient );

		Station_Meta_Saver::save( $this->station, $input );

		remove_action( 'added_post_meta', $meta_hook, 10 );
		remove_action( 'updated_post_meta', $meta_hook, 10 );
		remove_action( $set_hook, $set );
		remove_action( 'deleted_transient', $transient );

		return $writes;
	}

	/**
	 * With a valid URL and page: the old field errors are deleted, URL and page are
	 * written before the five metas, then the schedule.
	 */
	public function test_valid_save_writes_url_and_page_first() {
		set_transient( 'radplapag_station_field_errors_' . $this->station, 'Old error', 45 );

		$writes = $this->save_and_record_writes(
			array(
				'stream_url'  => 'https://radio.test/live.mp3',
				'player_page' => (string) $this->page,
			)
		);

		$this->assertSame(
			array(
				'deleted_transient:radplapag_station_field_errors_' . $this->station,
				'added_post_meta:radplapag_station_stream_url',
				'added_post_meta:radplapag_station_player_page',
				'added_post_meta:radplapag_station_background_id',
				'added_post_meta:radplapag_station_logo_id',
				'added_post_meta:radplapag_station_intro_audio_id',
				'added_post_meta:radplapag_station_theme_color',
				'added_post_meta:radplapag_station_visualizer',
				'added_post_meta:radplapag_station_schedule',
			),
			$writes
		);
		$this->assertFalse( $this->field_errors() );
		$this->assertSame( 'https://radio.test/live.mp3', $this->meta( 'stream_url' ) );
		$this->assertSame( (string) $this->page, $this->meta( 'player_page' ) );
		$this->assertSame( '[]', $this->meta( 'schedule' ) );
	}

	/**
	 * The URL is trimmed and passed through esc_url_raw().
	 */
	public function test_stream_url_is_trimmed_and_escaped() {
		Station_Meta_Saver::save(
			$this->station,
			array(
				'stream_url'  => "  radio.test/a b.mp3\n",
				'player_page' => $this->page,
			)
		);

		$this->assertSame( 'http://radio.test/a%20b.mp3', $this->meta( 'stream_url' ) );
	}

	/**
	 * A URL that esc_url_raw() empties is reported as missing.
	 */
	public function test_url_emptied_by_esc_url_raw_is_required() {
		Station_Meta_Saver::save(
			$this->station,
			array(
				'stream_url'  => 'javascript:alert(1)',
				'player_page' => $this->page,
			)
		);

		$this->assertSame( self::URL_REQUIRED, $this->field_errors() );
		$this->assertSame( '', $this->meta( 'stream_url' ) );
	}

	/**
	 * A URL that is not a string reads as empty.
	 */
	public function test_non_string_url_is_required() {
		Station_Meta_Saver::save(
			$this->station,
			array(
				'stream_url'  => array( 'https://radio.test/live.mp3' ),
				'player_page' => $this->page,
			)
		);

		$this->assertSame( self::URL_REQUIRED, $this->field_errors() );
	}

	/**
	 * Without fields both required messages are joined with a space, and the URL and
	 * page metas are not written.
	 */
	public function test_missing_fields_report_both_messages() {
		Station_Meta_Saver::save( $this->station, array() );

		$this->assertSame( self::URL_REQUIRED . ' ' . self::PAGE_REQUIRED, $this->field_errors() );
		$this->assertSame( '', $this->meta( 'stream_url' ) );
		$this->assertSame( '', $this->meta( 'player_page' ) );
		$this->assertSame( 'neutral', $this->meta( 'theme_color' ) );
		$this->assertSame( 'oscilloscope', $this->meta( 'visualizer' ) );
		$this->assertSame( '0', $this->meta( 'background_id' ) );
	}

	/**
	 * A page of another station is reported and kept, and the valid URL is written
	 * (K42, ADR 0048).
	 */
	public function test_page_of_another_station_is_reported() {
		update_post_meta( $this->station, 'radplapag_station_stream_url', 'https://radio.test/old.mp3' );
		$this->factory_rpp->station( 'Other', array( 'player_page' => $this->page ) );

		Station_Meta_Saver::save(
			$this->station,
			array(
				'stream_url'  => 'https://radio.test/live.mp3',
				'player_page' => $this->page,
			)
		);

		$this->assertSame( self::PAGE_TAKEN, $this->field_errors() );
		$this->assertSame( 'https://radio.test/live.mp3', $this->meta( 'stream_url' ) );
		$this->assertSame( '', $this->meta( 'player_page' ) );
	}

	/**
	 * A URL that fails keeps its saved value and does not stop a valid page from
	 * being written, in the order of a valid save (K42).
	 */
	public function test_invalid_url_still_writes_a_valid_page() {
		update_post_meta( $this->station, 'radplapag_station_stream_url', 'https://radio.test/old.mp3' );

		$writes = $this->save_and_record_writes(
			array(
				'stream_url'  => 'radio.example.com:8000/stream',
				'player_page' => (string) $this->page,
			)
		);

		$this->assertSame(
			array(
				'setted_transient:radplapag_station_field_errors_' . $this->station,
				'added_post_meta:radplapag_station_player_page',
				'added_post_meta:radplapag_station_background_id',
				'added_post_meta:radplapag_station_logo_id',
				'added_post_meta:radplapag_station_intro_audio_id',
				'added_post_meta:radplapag_station_theme_color',
				'added_post_meta:radplapag_station_visualizer',
				'added_post_meta:radplapag_station_schedule',
			),
			$writes
		);
		$this->assertSame( self::URL_REQUIRED, $this->field_errors() );
		$this->assertSame( 'https://radio.test/old.mp3', $this->meta( 'stream_url' ) );
		$this->assertSame( (string) $this->page, $this->meta( 'player_page' ) );
	}

	/**
	 * A page of another station keeps the saved page and does not stop a valid URL
	 * from being written (K42).
	 */
	public function test_taken_page_still_writes_a_valid_url() {
		$old_page = $this->factory_rpp->page( 'Old page' );
		update_post_meta( $this->station, 'radplapag_station_player_page', $old_page );
		$this->factory_rpp->station( 'Other', array( 'player_page' => $this->page ) );

		$writes = $this->save_and_record_writes(
			array(
				'stream_url'  => 'https://radio.test/live.mp3',
				'player_page' => (string) $this->page,
			)
		);

		$this->assertSame(
			array(
				'setted_transient:radplapag_station_field_errors_' . $this->station,
				'added_post_meta:radplapag_station_stream_url',
				'added_post_meta:radplapag_station_background_id',
				'added_post_meta:radplapag_station_logo_id',
				'added_post_meta:radplapag_station_intro_audio_id',
				'added_post_meta:radplapag_station_theme_color',
				'added_post_meta:radplapag_station_visualizer',
				'added_post_meta:radplapag_station_schedule',
			),
			$writes
		);
		$this->assertSame( self::PAGE_TAKEN, $this->field_errors() );
		$this->assertSame( 'https://radio.test/live.mp3', $this->meta( 'stream_url' ) );
		$this->assertSame( (string) $old_page, $this->meta( 'player_page' ) );
	}

	/**
	 * The assigned pages are only read when there is a player page.
	 */
	public function test_assigned_pages_are_read_only_with_a_page() {
		$queries = 0;
		$count   = static function ( $query ) use ( &$queries ) {
			if ( 'radplapag_station' === $query->get( 'post_type' ) ) {
				++$queries;
			}
		};
		add_action( 'pre_get_posts', $count );

		Station_Meta_Saver::save( $this->station, array( 'stream_url' => 'https://radio.test/live.mp3' ) );
		$without_page = $queries;
		Station_Meta_Saver::save(
			$this->station,
			array(
				'stream_url'  => 'https://radio.test/live.mp3',
				'player_page' => $this->page,
			)
		);

		remove_action( 'pre_get_posts', $count );
		$this->assertSame( 0, $without_page );
		$this->assertSame( 1, $queries );
	}

	/**
	 * The IDs go through absint() and the keys through sanitize_key() before the
	 * whitelists.
	 */
	public function test_wordpress_sanitizers_run_before_the_core() {
		$image = $this->factory_rpp->image( 'Logo' );
		$audio = $this->factory_rpp->audio( 'Intro' );

		Station_Meta_Saver::save(
			$this->station,
			array(
				'stream_url'     => 'https://radio.test/live.mp3',
				'player_page'    => $this->page . 'abc',
				'background_id'  => '-' . $image,
				'logo_id'        => ' ' . $image,
				'intro_audio_id' => (string) $audio,
				'theme_color'    => 'Blue',
				'visualizer'     => 'BARS ',
			)
		);

		$this->assertFalse( $this->field_errors() );
		$this->assertSame( (string) $this->page, $this->meta( 'player_page' ) );
		$this->assertSame( (string) $image, $this->meta( 'background_id' ) );
		$this->assertSame( (string) $image, $this->meta( 'logo_id' ) );
		$this->assertSame( (string) $audio, $this->meta( 'intro_audio_id' ) );
		$this->assertSame( 'blue', $this->meta( 'theme_color' ) );
		$this->assertSame( 'bars', $this->meta( 'visualizer' ) );
	}

	/**
	 * Attachments of the wrong type keep the stored value and each one adds its
	 * message to the field errors transient (K37, ADR 0048).
	 */
	public function test_wrong_attachments_keep_the_stored_value_with_a_message() {
		$ogg   = $this->factory_rpp->audio( 'Intro', 'audio/ogg' );
		$image = $this->factory_rpp->image( 'Image' );
		$mp3   = $this->factory_rpp->audio( 'Mp3' );
		update_post_meta( $this->station, 'radplapag_station_background_id', $image );
		update_post_meta( $this->station, 'radplapag_station_logo_id', $image );
		update_post_meta( $this->station, 'radplapag_station_intro_audio_id', $mp3 );

		Station_Meta_Saver::save(
			$this->station,
			array(
				'stream_url'     => 'https://radio.test/live.mp3',
				'player_page'    => $this->page,
				'background_id'  => $ogg,
				'logo_id'        => $ogg,
				'intro_audio_id' => $ogg,
			)
		);

		$this->assertSame(
			'Background Image must be an image; the previous one was kept. Logo Image must be an image; the previous one was kept. Welcome Audio must be an MP3 file; the previous one was kept.',
			$this->field_errors()
		);
		$this->assertSame( (string) $image, $this->meta( 'background_id' ) );
		$this->assertSame( (string) $image, $this->meta( 'logo_id' ) );
		$this->assertSame( (string) $mp3, $this->meta( 'intro_audio_id' ) );
		$this->assertSame( 'https://radio.test/live.mp3', $this->meta( 'stream_url' ) );
		$this->assertSame( (string) $this->page, $this->meta( 'player_page' ) );
	}

	/**
	 * A 0 sent (the attachment removed) is still written (K37, ADR 0048).
	 */
	public function test_removed_attachments_are_written_as_zero() {
		$image = $this->factory_rpp->image( 'Image' );
		update_post_meta( $this->station, 'radplapag_station_logo_id', $image );

		Station_Meta_Saver::save(
			$this->station,
			array(
				'stream_url'  => 'https://radio.test/live.mp3',
				'player_page' => $this->page,
				'logo_id'     => 0,
			)
		);

		$this->assertFalse( $this->field_errors() );
		$this->assertSame( '0', $this->meta( 'logo_id' ) );
	}

	/**
	 * A valid schedule is stored as JSON and an invalid one sets its transient and
	 * keeps the meta.
	 */
	public function test_schedule_goes_through_the_schedule_sanitizer() {
		$program = $this->factory_rpp->program( 'Morning' );
		$slot    = array(
			'program_id' => (string) $program,
			'start'      => '06:00',
			'end'        => '10:00',
		);

		Station_Meta_Saver::save( $this->station, array( 'schedule' => array( 'monday' => array( $slot ) ) ) );
		$saved = $this->meta( 'schedule' );

		$slot['program_id'] = '';
		Station_Meta_Saver::save( $this->station, array( 'schedule' => array( 'monday' => array( $slot ) ) ) );

		$this->assertSame(
			wp_json_encode(
				array(
					'monday' => array(
						array(
							'program_id' => $program,
							'start'      => '06:00',
							'end'        => '10:00',
							'is_rerun'   => false,
						),
					),
				)
			),
			$saved
		);
		$this->assertSame( $saved, $this->meta( 'schedule' ) );
		$this->assertIsString( get_transient( 'radplapag_station_schedule_errors_' . $this->station ) );
	}

	/**
	 * A saved slot whose program was deleted for good is kept when the station is
	 * saved again with it (K106 of docs/known-issues.md, ADR 0062).
	 */
	public function test_keeps_a_saved_slot_whose_program_is_deleted() {
		$program = $this->factory_rpp->program( 'Morning' );
		$slot    = array(
			'program_id' => (string) $program,
			'start'      => '06:00',
			'end'        => '10:00',
		);
		Station_Meta_Saver::save( $this->station, array( 'schedule' => array( 'monday' => array( $slot ) ) ) );
		$saved = $this->meta( 'schedule' );
		wp_delete_post( $program, true );

		Station_Meta_Saver::save( $this->station, array( 'schedule' => array( 'monday' => array( $slot ) ) ) );

		$this->assertFalse( get_transient( 'radplapag_station_schedule_errors_' . $this->station ) );
		$this->assertSame( $saved, $this->meta( 'schedule' ) );
	}

	/**
	 * A program ID that does not exist and was not in the saved schedule is still
	 * rejected, and the meta is kept.
	 */
	public function test_rejects_a_missing_program_that_was_not_saved() {
		update_post_meta( $this->station, 'radplapag_station_schedule', '{}' );
		$slot = array(
			'program_id' => '999999',
			'start'      => '06:00',
			'end'        => '10:00',
		);

		Station_Meta_Saver::save( $this->station, array( 'schedule' => array( 'monday' => array( $slot ) ) ) );

		$this->assertSame( 'Radio show on Monday: Please select a valid radio show.', get_transient( 'radplapag_station_schedule_errors_' . $this->station ) );
		$this->assertSame( '{}', $this->meta( 'schedule' ) );
	}

	/**
	 * An overlap with the slot of a deleted program names it "Radio Show #ID (Deleted)".
	 */
	public function test_overlap_names_a_deleted_program_by_its_label() {
		$deleted = $this->factory_rpp->program( 'Gone' );
		$kept    = $this->factory_rpp->program( 'Night Owl' );
		$slot    = array(
			'program_id' => (string) $deleted,
			'start'      => '06:00',
			'end'        => '10:00',
		);
		Station_Meta_Saver::save( $this->station, array( 'schedule' => array( 'monday' => array( $slot ) ) ) );
		wp_delete_post( $deleted, true );
		$overlapping = array(
			'program_id' => (string) $kept,
			'start'      => '08:00',
			'end'        => '12:00',
		);

		Station_Meta_Saver::save( $this->station, array( 'schedule' => array( 'monday' => array( $slot, $overlapping ) ) ) );

		$this->assertSame(
			'Radio show “Night Owl” on Monday: Time slot overlaps with “Radio Show #' . $deleted . ' (Deleted)”.',
			get_transient( 'radplapag_station_schedule_errors_' . $this->station )
		);
	}

	/**
	 * A schedule that is not an array reads as empty.
	 */
	public function test_non_array_schedule_reads_as_empty() {
		Station_Meta_Saver::save( $this->station, array( 'schedule' => 'monday' ) );

		$this->assertSame( '[]', $this->meta( 'schedule' ) );
	}

	// Hide title (ADR 0054).

	/**
	 * Checked, the hide title meta is written as '1', after the visualizer and
	 * before the schedule.
	 */
	public function test_checked_hide_title_is_written_as_one() {
		$writes = $this->save_and_record_writes( array( 'hide_title' => true ) );

		$this->assertSame( '1', $this->meta( 'hide_title' ) );
		$visualizer = array_search( 'added_post_meta:radplapag_station_visualizer', $writes, true );
		$this->assertSame( 'added_post_meta:radplapag_station_hide_title', $writes[ $visualizer + 1 ] );
		$this->assertSame( 'added_post_meta:radplapag_station_schedule', $writes[ $visualizer + 2 ] );
	}

	/**
	 * Unchecked, a stored hide title meta is deleted: no row is left.
	 */
	public function test_unchecked_hide_title_deletes_the_meta() {
		update_post_meta( $this->station, 'radplapag_station_hide_title', '1' );

		Station_Meta_Saver::save( $this->station, array( 'hide_title' => false ) );

		$this->assertFalse( metadata_exists( 'post', $this->station, 'radplapag_station_hide_title' ) );
	}

	/**
	 * A station without the meta (one of 3.4.2) saved without the checkbox gets no
	 * hide title row, and nothing about it is written or deleted.
	 */
	public function test_save_without_the_checkbox_writes_no_hide_title() {
		$deleted = array();
		$hook    = static function ( $meta_ids, $object_id, $meta_key ) use ( &$deleted ) {
			$deleted[] = $meta_key;
		};
		add_action( 'deleted_post_meta', $hook, 10, 3 );

		$writes = $this->save_and_record_writes( array() );

		remove_action( 'deleted_post_meta', $hook, 10 );
		$this->assertNotContains( 'added_post_meta:radplapag_station_hide_title', $writes );
		$this->assertSame( array(), $deleted );
		$this->assertFalse( metadata_exists( 'post', $this->station, 'radplapag_station_hide_title' ) );
	}

	// Show song (ADR 0068).

	/**
	 * Checked, the show song meta is written as '1', after the hide title and
	 * before the schedule.
	 */
	public function test_checked_show_song_is_written_as_one() {
		$writes = $this->save_and_record_writes(
			array(
				'hide_title' => true,
				'show_song'  => true,
			)
		);

		$this->assertSame( '1', $this->meta( 'show_song' ) );
		$hide_title = array_search( 'added_post_meta:radplapag_station_hide_title', $writes, true );
		$this->assertSame( 'added_post_meta:radplapag_station_show_song', $writes[ $hide_title + 1 ] );
		$this->assertSame( 'added_post_meta:radplapag_station_schedule', $writes[ $hide_title + 2 ] );
	}

	/**
	 * Unchecked, a stored show song meta is deleted: no row is left.
	 */
	public function test_unchecked_show_song_deletes_the_meta() {
		update_post_meta( $this->station, 'radplapag_station_show_song', '1' );

		Station_Meta_Saver::save( $this->station, array( 'show_song' => false ) );

		$this->assertFalse( metadata_exists( 'post', $this->station, 'radplapag_station_show_song' ) );
	}

	/**
	 * A station without the meta (one of 3.4.2) saved without the checkbox gets no
	 * show song row.
	 */
	public function test_save_without_the_checkbox_writes_no_show_song() {
		$writes = $this->save_and_record_writes( array() );

		$this->assertNotContains( 'added_post_meta:radplapag_station_show_song', $writes );
		$this->assertFalse( metadata_exists( 'post', $this->station, 'radplapag_station_show_song' ) );
	}

	// Show site link (ADR 0085).

	/**
	 * Checked, the show site link meta is written as '1', after the show song and
	 * before the schedule.
	 */
	public function test_checked_show_site_link_is_written_as_one() {
		$writes = $this->save_and_record_writes(
			array(
				'show_song'      => true,
				'show_site_link' => true,
			)
		);

		$this->assertSame( '1', $this->meta( 'show_site_link' ) );
		$show_song = array_search( 'added_post_meta:radplapag_station_show_song', $writes, true );
		$this->assertSame( 'added_post_meta:radplapag_station_show_site_link', $writes[ $show_song + 1 ] );
		$this->assertSame( 'added_post_meta:radplapag_station_schedule', $writes[ $show_song + 2 ] );
	}

	/**
	 * Unchecked, a stored show site link meta is deleted: no row is left.
	 */
	public function test_unchecked_show_site_link_deletes_the_meta() {
		update_post_meta( $this->station, 'radplapag_station_show_site_link', '1' );

		Station_Meta_Saver::save( $this->station, array( 'show_site_link' => false ) );

		$this->assertFalse( metadata_exists( 'post', $this->station, 'radplapag_station_show_site_link' ) );
	}

	/**
	 * A station without the meta (one of 3.4.2) saved without the checkbox gets no
	 * show site link row.
	 */
	public function test_save_without_the_checkbox_writes_no_show_site_link() {
		$writes = $this->save_and_record_writes( array() );

		$this->assertNotContains( 'added_post_meta:radplapag_station_show_site_link', $writes );
		$this->assertFalse( metadata_exists( 'post', $this->station, 'radplapag_station_show_site_link' ) );
	}

	// Static animation and its color (ADR 0120).

	/**
	 * Given, the static animation and its color are written right after the
	 * visualizer, through sanitize_key() and their lists.
	 */
	public function test_static_animation_fields_are_written_after_the_visualizer() {
		$writes = $this->save_and_record_writes(
			array(
				'static_animation'       => 'Sweep ',
				'static_animation_color' => 'blue',
			)
		);

		$this->assertSame( 'sweep', $this->meta( 'static_animation' ) );
		$this->assertSame( 'blue', $this->meta( 'static_animation_color' ) );
		$visualizer = array_search( 'added_post_meta:radplapag_station_visualizer', $writes, true );
		$this->assertSame( 'added_post_meta:radplapag_station_static_animation', $writes[ $visualizer + 1 ] );
		$this->assertSame( 'added_post_meta:radplapag_station_static_animation_color', $writes[ $visualizer + 2 ] );
	}

	/**
	 * Values off the lists are written as the defaults, `dots` and `red`.
	 */
	public function test_off_list_static_animation_fields_are_written_as_the_defaults() {
		Station_Meta_Saver::save(
			$this->station,
			array(
				'static_animation'       => 'wave',
				'static_animation_color' => 3,
			)
		);

		$this->assertSame( 'dots', $this->meta( 'static_animation' ) );
		$this->assertSame( 'red', $this->meta( 'static_animation_color' ) );
	}

	/**
	 * Without the keys in the input, the stored values are kept and nothing is written.
	 */
	public function test_missing_static_animation_fields_keep_the_meta() {
		update_post_meta( $this->station, 'radplapag_station_static_animation', 'scanner' );
		update_post_meta( $this->station, 'radplapag_station_static_animation_color', 'green' );

		$writes = $this->save_and_record_writes( array() );

		$this->assertNotContains( 'updated_post_meta:radplapag_station_static_animation', $writes );
		$this->assertNotContains( 'updated_post_meta:radplapag_station_static_animation_color', $writes );
		$this->assertSame( 'scanner', $this->meta( 'static_animation' ) );
		$this->assertSame( 'green', $this->meta( 'static_animation_color' ) );
	}

	// SEO title and description (ADR 0086).

	/**
	 * Filled, the SEO fields are written trimmed, after the schedule.
	 */
	public function test_seo_fields_are_written_trimmed_after_the_schedule() {
		$writes = $this->save_and_record_writes(
			array(
				'seo_title'       => '  Rock & Roll "Live" 100%  ',
				'seo_description' => ' News, music & more. ',
			)
		);

		$this->assertSame( 'Rock & Roll "Live" 100%', $this->meta( 'seo_title' ) );
		$this->assertSame( 'News, music & more.', $this->meta( 'seo_description' ) );
		$schedule = array_search( 'added_post_meta:radplapag_station_schedule', $writes, true );
		$this->assertSame( 'added_post_meta:radplapag_station_seo_title', $writes[ $schedule + 1 ] );
		$this->assertSame( 'added_post_meta:radplapag_station_seo_description', $writes[ $schedule + 2 ] );
	}

	/**
	 * A backslash is kept: the value is slashed before update_post_meta().
	 */
	public function test_seo_fields_keep_a_backslash() {
		Station_Meta_Saver::save( $this->station, array( 'seo_title' => 'C:\\x' ) );

		$this->assertSame( 'C:\\x', $this->meta( 'seo_title' ) );
	}

	/**
	 * Emptied (or only spaces), a stored SEO field is deleted: no row is left.
	 */
	public function test_emptied_seo_fields_delete_the_meta() {
		update_post_meta( $this->station, 'radplapag_station_seo_title', 'Old' );
		update_post_meta( $this->station, 'radplapag_station_seo_description', 'Old' );

		Station_Meta_Saver::save(
			$this->station,
			array(
				'seo_title'       => '',
				'seo_description' => '   ',
			)
		);

		$this->assertFalse( metadata_exists( 'post', $this->station, 'radplapag_station_seo_title' ) );
		$this->assertFalse( metadata_exists( 'post', $this->station, 'radplapag_station_seo_description' ) );
	}

	/**
	 * Without the SEO keys in the input, the stored SEO fields are kept (ADR 0086).
	 */
	public function test_missing_seo_fields_keep_the_meta() {
		update_post_meta( $this->station, 'radplapag_station_seo_title', 'Title' );
		update_post_meta( $this->station, 'radplapag_station_seo_description', 'Description' );

		Station_Meta_Saver::save( $this->station, array() );

		$this->assertSame( 'Title', $this->meta( 'seo_title' ) );
		$this->assertSame( 'Description', $this->meta( 'seo_description' ) );
	}

	/**
	 * A station saved without the SEO fields (one of 3.4.2) gets no SEO rows.
	 */
	public function test_save_without_the_seo_fields_writes_no_rows() {
		$writes = $this->save_and_record_writes( array() );

		$this->assertNotContains( 'added_post_meta:radplapag_station_seo_title', $writes );
		$this->assertNotContains( 'added_post_meta:radplapag_station_seo_description', $writes );
		$this->assertFalse( metadata_exists( 'post', $this->station, 'radplapag_station_seo_title' ) );
		$this->assertFalse( metadata_exists( 'post', $this->station, 'radplapag_station_seo_description' ) );
	}
}
