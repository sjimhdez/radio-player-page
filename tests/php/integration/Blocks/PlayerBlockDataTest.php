<?php
/**
 * Tests of RadioPlayerPage\WP\Player_Block.
 *
 * @package radio-player-page
 */

namespace RadioPlayerPage\Tests\Integration\Blocks;

use RadioPlayerPage\Tests\Integration\Support\Clock;
use RadioPlayerPage\Tests\Integration\Support\Factory;
use RadioPlayerPage\WP\Player_Block;
use WP_UnitTestCase;

/**
 * The data the player block prints for its view script (ADR 0096): stream, name,
 * images, the public schedule with its program names, the station time zone, the
 * radio show on air, the accent and the link to a served player page.
 */
final class PlayerBlockDataTest extends WP_UnitTestCase {

	/**
	 * Fixture factory.
	 *
	 * @var Factory
	 */
	private $factory_rpp;

	/**
	 * Creates the factory.
	 */
	public function set_up() {
		parent::set_up();

		$this->factory_rpp = new Factory();
	}

	/**
	 * Restores the site time zone.
	 */
	public function tear_down() {
		update_option( 'timezone_string', '' );
		update_option( 'gmt_offset', 0 );

		parent::tear_down();
	}

	/**
	 * A schedule entry.
	 *
	 * @param int    $program_id Program post ID.
	 * @param string $start      Start, HH:MM.
	 * @param string $end        End, HH:MM.
	 * @param bool   $is_rerun   Whether it is a rerun.
	 * @return array
	 */
	private static function slot( $program_id, $start, $end, $is_rerun = false ) {
		return array(
			'program_id' => (string) $program_id,
			'start'      => $start,
			'end'        => $end,
			'is_rerun'   => $is_rerun,
		);
	}

	/**
	 * The station row of radplapag_get_config() with that ID.
	 *
	 * @param int $station_id Station post ID.
	 * @return array<string, mixed>
	 */
	private static function row( $station_id ) {
		foreach ( radplapag_get_config()['stations'] as $station ) {
			if ( (int) $station['id'] === (int) $station_id ) {
				return $station;
			}
		}
		return array();
	}

	/**
	 * A station with the given meta and schedule.
	 *
	 * @param array $args     Station meta, as Factory::station() takes it.
	 * @param array $schedule Schedule by day.
	 * @return int Station post ID.
	 */
	private function station( array $args = array(), array $schedule = array() ) {
		$id = $this->factory_rpp->station( 'Rock & Roll', $args );
		update_post_meta( $id, 'radplapag_station_schedule', wp_slash( wp_json_encode( $schedule ) ) );
		return $id;
	}

	/**
	 * Stream, decoded name, logo and accent of the color scheme.
	 */
	public function test_station_fields() {
		$logo = $this->factory_rpp->image( 'Logo' );
		$id   = $this->station(
			array(
				'stream_url'    => 'https://radio.example/live.mp3',
				'logo_id'       => $logo,
				'background_id' => $this->factory_rpp->image( 'Background' ),
				'theme_color'   => 'blue',
			)
		);

		$data = Player_Block::data( self::row( $id ) );

		$this->assertSame( 'https://radio.example/live.mp3', $data['streamUrl'] );
		$this->assertSame( 'Rock & Roll', $data['name'] );
		$this->assertSame( wp_get_attachment_image_url( $logo, 'full' ), $data['logoUrl'] );
		$this->assertSame( $logo, $data['imageId'] );
		$this->assertSame( '#009ACE', $data['accent'] );
	}

	/**
	 * Without a logo the card shows the background; without either, nothing.
	 */
	public function test_image_falls_back_to_the_background() {
		$background = $this->factory_rpp->image( 'Background' );

		$with_background = Player_Block::data( self::row( $this->station( array( 'background_id' => $background ) ) ) );
		$without_images  = Player_Block::data( self::row( $this->station() ) );

		$this->assertNull( $with_background['logoUrl'] );
		$this->assertSame( $background, $with_background['imageId'] );
		$this->assertSame( 0, $without_images['imageId'] );
		$this->assertSame( '#FFFFFF', $without_images['accent'] );
	}

	/**
	 * Without a station title the name is the site title, as on the player page.
	 */
	public function test_untitled_station_uses_the_site_title() {
		$id = $this->factory_rpp->station( '' );

		$this->assertSame( get_bloginfo( 'name' ), Player_Block::data( self::row( $id ) )['name'] );
	}

	/**
	 * Only the slots of public programs are printed, with their names (ADR 0045).
	 */
	public function test_schedule_has_public_programs_only() {
		$f      = $this->factory_rpp;
		$public = $f->program( 'News & Talk' );
		$draft  = $f->program( 'Draft', array(), 'draft' );
		$id     = $this->station(
			array(),
			array(
				'monday'  => array( self::slot( $public, '09:00', '10:00', true ), self::slot( $draft, '10:00', '11:00' ) ),
				'tuesday' => array( self::slot( $draft, '10:00', '11:00' ) ),
			)
		);

		$data = Player_Block::data( self::row( $id ) );

		$this->assertSame(
			array(
				'monday' => array(
					array(
						'program_id' => (string) $public,
						'start'      => '09:00',
						'end'        => '10:00',
						'is_rerun'   => true,
					),
				),
			),
			$data['schedule']
		);
		$this->assertSame(
			array(
				array(
					'id'   => (string) $public,
					'name' => 'News & Talk',
				),
			),
			$data['programs']
		);
	}

	/**
	 * Without slots the schedule is empty.
	 */
	public function test_station_without_schedule() {
		$data = Player_Block::data( self::row( $this->station() ) );

		$this->assertSame( array(), $data['schedule'] );
		$this->assertSame( array(), $data['programs'] );
		$this->assertNull( $data['onAir'] );
	}

	/**
	 * An IANA time zone gives its name and its current offset, +5:30 included (ADR 0046).
	 */
	public function test_iana_time_zone() {
		update_option( 'timezone_string', 'Asia/Kolkata' );

		$data = Player_Block::data( self::row( $this->station() ) );

		$this->assertSame( 'Asia/Kolkata', $data['timezone'] );
		$this->assertSame( 5.5, $data['timezoneOffset'] );
	}

	/**
	 * A fixed offset has no IANA name, only the offset, negative included.
	 */
	public function test_fixed_offset() {
		update_option( 'timezone_string', '' );
		update_option( 'gmt_offset', -3.5 );

		$data = Player_Block::data( self::row( $this->station() ) );

		$this->assertNull( $data['timezone'] );
		$this->assertSame( -3.5, $data['timezoneOffset'] );
	}

	/**
	 * The radio show on air at the server time, with its rerun mark.
	 */
	public function test_radio_show_on_air() {
		$f       = $this->factory_rpp;
		$morning = $f->program( 'Morning' );
		$later   = $f->program( 'Later' );
		$id      = $this->station();

		$data = Clock::run(
			'wednesday',
			'10:55',
			function ( Clock $clock ) use ( $id, $morning, $later ) {
				update_post_meta(
					$id,
					'radplapag_station_schedule',
					wp_slash(
						wp_json_encode(
							$clock->rotate_schedule(
								array(
									'wednesday' => array(
										self::slot( $morning, '09:00', '11:00', true ),
										self::slot( $later, '11:00', '12:00' ),
									),
								)
							)
						)
					)
				);
				return Player_Block::data( self::row( $id ) );
			}
		);

		$this->assertSame(
			array(
				'id'      => (string) $morning,
				'name'    => 'Morning',
				'isRerun' => true,
			),
			$data['onAir']
		);
	}

	/**
	 * The link to the player page only when that page is served (K50).
	 */
	public function test_player_page_link_only_when_served() {
		$f         = $this->factory_rpp;
		$served    = $f->page( 'Served' );
		$draft     = $f->page( 'Draft' );
		$protected = $f->page( 'Protected' );
		$private   = $f->page( 'Private' );
		$posts     = $f->page( 'Posts' );
		wp_update_post(
			array(
				'ID'          => $draft,
				'post_status' => 'draft',
			)
		);
		wp_update_post(
			array(
				'ID'          => $private,
				'post_status' => 'private',
			)
		);
		wp_update_post(
			array(
				'ID'            => $protected,
				'post_password' => 'secret',
			)
		);
		update_option( 'show_on_front', 'page' );
		update_option( 'page_for_posts', $posts );

		$link = function ( $page ) {
			return Player_Block::data( self::row( $this->station( array( 'player_page' => $page ) ) ) )['playerPageUrl'];
		};

		$this->assertSame( get_permalink( $served ), $link( $served ) );
		$this->assertSame( '', $link( $draft ) );
		$this->assertSame( '', $link( $protected ) );
		$this->assertSame( '', $link( $private ) );
		$this->assertSame( '', $link( $posts ) );
		$this->assertSame( '', $link( 0 ) );
	}
}
