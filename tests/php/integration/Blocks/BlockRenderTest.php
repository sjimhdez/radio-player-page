<?php
/**
 * Characterization of the render, registration and editor data of the three blocks (3.4.2).
 *
 * @package radio-player-page
 */

namespace RadioPlayerPage\Tests\Integration\Blocks;

use RadioPlayerPage\Tests\Integration\Support\Clock;
use RadioPlayerPage\Tests\Integration\Support\Factory;
use RadioPlayerPage\Tests\Integration\Support\Snapshot;
use WP_Block_Type_Registry;
use WP_REST_Request;
use WP_UnitTestCase;

/**
 * Pins the markup of `radplapag/schedule`, `radplapag/programs-list` and
 * `radplapag/now-playing` (SPEC.md §3.5) with snapshots in
 * tests/php/integration/snapshots/blocks/, rendered through render_block() so that
 * get_block_wrapper_attributes() runs as on a real page.
 *
 * The site is on a real Wednesday at 10:55 (Clock with an exact day), so `natural`
 * (Monday to Sunday) and `current_first` (Wednesday first) give different orders.
 * Rotating the days instead would make `natural` depend on today's weekday (K73).
 *
 * Fixture: station «Main» (player page «Player») with Morning (logo and both
 * descriptions; Wednesday 09:00–11:00, on air, and Monday 09:00–10:00), Early
 * (no meta; Wednesday 07:00–08:00) and Later (description only; Wednesday
 * 11:00–12:00, a rerun, coming up); station «Second» (no player page) with Early on
 * air (Wednesday 10:00–11:30); station «Silent» with Tuesday only.
 *
 * Cases:
 * - the wrapper carries its class once, on WP 6.6 and on newer WP (K6);
 * - schedule: dayOrder × showDescription × showExtendedDescription (8 snapshots);
 *   invalid index and a schedule without slots → «No weekly schedule» message;
 * - programs list: showImage × showDescription × showExtendedDescription ×
 *   showSchedule (16 snapshots); invalid index → «No radio shows» message;
 * - now playing: showLogo × «Main» (logo, link, upcoming rerun) and «Second» (no
 *   logo, no link) (4 snapshots); nothing on air or invalid index → empty on the
 *   front and in other REST responses; in the block renderer route → the editor
 *   placeholder;
 * - station: `stationId` wins over `stationIndex`, an unpublished one renders the
 *   empty block, and a block without it renders by `stationIndex` (K46);
 * - registration: apiVersion, attributes and defaults, supports, render callback and
 *   editor script handle;
 * - editor data: `{ stations: [ { label, id } ] }`, with «Radio Station N» for untitled
 *   stations, and nothing when the editor script is not registered.
 */
final class BlockRenderTest extends WP_UnitTestCase {

	const BLOCKS = array(
		'schedule'      => 'radplapagScheduleBlock',
		'programs-list' => 'radplapagProgramsListBlock',
		'now-playing'   => 'radplapagNowPlayingBlock',
		'player'        => 'radplapagPlayerBlock',
	);

	/**
	 * Fixture factory.
	 *
	 * @var Factory
	 */
	private $factory_rpp;

	/**
	 * Station title → post ID.
	 *
	 * @var array<string, int>
	 */
	private $stations = array();

	/**
	 * Station title → schedule.
	 *
	 * @var array<string, array>
	 */
	private $schedules = array();

	/**
	 * Creates the programs and stations; schedules are written by render_at().
	 */
	public function set_up() {
		parent::set_up();

		$this->factory_rpp = new Factory();
		$f                 = $this->factory_rpp;

		$morning = $f->program(
			'Morning',
			array(
				'description'          => 'Wake up',
				'extended_description' => 'News & music',
				'logo_id'              => $f->image( 'Morning logo' ),
			)
		);
		$early   = $f->program( 'Early' );
		$later   = $f->program( 'Later', array( 'description' => 'Afternoon talk' ) );

		$this->stations['Main']   = $f->station(
			'Main',
			array(
				'player_page' => $f->page( 'Player' ),
				'menu_order'  => 0,
			)
		);
		$this->stations['Second'] = $f->station( 'Second', array( 'menu_order' => 1 ) );
		$this->stations['Silent'] = $f->station( 'Silent', array( 'menu_order' => 2 ) );

		$this->schedules = array(
			'Main'   => array(
				'monday'    => array( self::slot( $morning, '09:00', '10:00' ) ),
				'wednesday' => array(
					self::slot( $later, '11:00', '12:00', true ),
					self::slot( $morning, '09:00', '11:00' ),
					self::slot( $early, '07:00', '08:00' ),
				),
			),
			'Second' => array(
				'wednesday' => array( self::slot( $early, '10:00', '11:30' ) ),
			),
			'Silent' => array(
				'tuesday' => array( self::slot( $early, '20:00', '21:00' ) ),
			),
		);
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
	 * Renders a block with the site on Wednesday 10:55.
	 *
	 * @param string $name  Block name without the namespace.
	 * @param array  $attrs Block attributes.
	 * @return string
	 */
	private function render_at( $name, array $attrs ) {
		return Clock::run(
			'wednesday',
			'10:55',
			function ( Clock $clock ) use ( $name, $attrs ) {
				foreach ( $this->schedules as $title => $schedule ) {
					update_post_meta(
						$this->stations[ $title ],
						'radplapag_station_schedule',
						wp_slash( wp_json_encode( $schedule ) )
					);
				}

				$html = self::render( $name, $attrs );
				if ( ! $clock->holds() ) {
					$this->fail( 'The minute changed while rendering.' );
				}

				return $html;
			},
			true
		);
	}

	/**
	 * Renders a block as a page would.
	 *
	 * @param string $name  Block name without the namespace.
	 * @param array  $attrs Block attributes.
	 * @return string
	 */
	private static function render( $name, array $attrs ) {
		return render_block(
			array(
				'blockName'    => 'radplapag/' . $name,
				'attrs'        => $attrs,
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			)
		);
	}

	/**
	 * Every combination of the given boolean attributes, keyed by a file-name suffix.
	 *
	 * @param array<string, string> $flags Attribute → short name.
	 * @return array<string, array>
	 */
	private static function combinations( array $flags ) {
		$out = array( '' => array() );
		foreach ( $flags as $attribute => $short ) {
			$next = array();
			foreach ( $out as $suffix => $attrs ) {
				foreach ( array( true, false ) as $value ) {
					$next[ $suffix . '-' . ( $value ? '' : 'no' ) . $short ] = $attrs + array( $attribute => $value );
				}
			}
			$out = $next;
		}

		return $out;
	}

	/**
	 * The 8 attribute combinations of the schedule block.
	 *
	 * @return array<string, array{string, array}>
	 */
	public function schedule_attributes() {
		$out = array();
		foreach ( array( 'natural', 'current_first' ) as $order ) {
			$flags = array(
				'showDescription'         => 'desc',
				'showExtendedDescription' => 'ext',
			);
			foreach ( self::combinations( $flags ) as $suffix => $attrs ) {
				$file         = 'schedule-' . str_replace( '_', '-', $order ) . $suffix . '.html';
				$out[ $file ] = array(
					$file,
					array(
						'stationIndex' => 0,
						'dayOrder'     => $order,
					) + $attrs,
				);
			}
		}

		return $out;
	}

	/**
	 * The 16 attribute combinations of the programs list block.
	 *
	 * @return array<string, array{string, array}>
	 */
	public function programs_list_attributes() {
		$flags = array(
			'showImage'               => 'image',
			'showDescription'         => 'desc',
			'showExtendedDescription' => 'ext',
			'showSchedule'            => 'schedule',
		);
		$out   = array();
		foreach ( self::combinations( $flags ) as $suffix => $attrs ) {
			$file         = 'programs-list' . $suffix . '.html';
			$out[ $file ] = array( $file, array( 'stationIndex' => 0 ) + $attrs );
		}

		return $out;
	}

	/**
	 * The 4 now playing cases: showLogo × station.
	 *
	 * @return array<string, array{string, array}>
	 */
	public function now_playing_attributes() {
		$out      = array();
		$stations = array(
			0 => 'main',
			1 => 'second',
		);
		foreach ( $stations as $index => $station ) {
			foreach ( array( true, false ) as $show_logo ) {
				$file         = 'now-playing-' . $station . '-' . ( $show_logo ? '' : 'no' ) . 'logo.html';
				$out[ $file ] = array(
					$file,
					array(
						'stationIndex' => $index,
						'showLogo'     => $show_logo,
					),
				);
			}
		}

		return $out;
	}

	/**
	 * The schedule block markup for each attribute combination.
	 *
	 * @dataProvider schedule_attributes
	 *
	 * @param string $file  Snapshot file name.
	 * @param array  $attrs Block attributes.
	 */
	public function test_schedule_render( $file, array $attrs ) {
		Snapshot::assert_matches( $this, 'blocks/' . $file, $this->render_at( 'schedule', $attrs ), $this->factory_rpp->names() );
	}

	/**
	 * The programs list block markup for each attribute combination.
	 *
	 * @dataProvider programs_list_attributes
	 *
	 * @param string $file  Snapshot file name.
	 * @param array  $attrs Block attributes.
	 */
	public function test_programs_list_render( $file, array $attrs ) {
		Snapshot::assert_matches( $this, 'blocks/' . $file, $this->render_at( 'programs-list', $attrs ), $this->factory_rpp->names() );
	}

	/**
	 * The now playing block markup for each case.
	 *
	 * @dataProvider now_playing_attributes
	 *
	 * @param string $file  Snapshot file name.
	 * @param array  $attrs Block attributes.
	 */
	public function test_now_playing_render( $file, array $attrs ) {
		Snapshot::assert_matches( $this, 'blocks/' . $file, $this->render_at( 'now-playing', $attrs ), $this->factory_rpp->names() );
	}

	/**
	 * With `stationId`, each block renders that station whatever `stationIndex` says
	 * (K46); a block saved before 3.5.0, without it, still renders by `stationIndex`.
	 *
	 * @dataProvider station_blocks
	 *
	 * @param string $name Block name without the namespace.
	 */
	public function test_station_id_picks_the_station( $name ) {
		$by_index = self::without_unique_ids( $this->render_at( $name, array( 'stationIndex' => 1 ) ) );

		$this->assertNotSame( $by_index, self::without_unique_ids( $this->render_at( $name, array( 'stationIndex' => 0 ) ) ) );
		$this->assertSame(
			$by_index,
			self::without_unique_ids(
				$this->render_at(
					$name,
					array(
						'stationId'    => $this->stations['Second'],
						'stationIndex' => 0,
					)
				)
			)
		);
	}

	/**
	 * A `stationId` that is not a published station renders the empty block, as an
	 * invalid index does, never the station at `stationIndex` (K46).
	 *
	 * @dataProvider station_blocks
	 *
	 * @param string $name Block name without the namespace.
	 */
	public function test_unpublished_station_id_renders_empty( $name ) {
		wp_update_post(
			array(
				'ID'          => $this->stations['Second'],
				'post_status' => 'draft',
			)
		);

		$this->assertSame(
			$this->render_at( $name, array( 'stationIndex' => 99 ) ),
			$this->render_at(
				$name,
				array(
					'stationId'    => $this->stations['Second'],
					'stationIndex' => 0,
				)
			)
		);
	}

	/**
	 * The function get_block_wrapper_attributes() already adds the generated class
	 * `wp-block-radplapag-<name>`, so the renders do not pass it again: it appears once on
	 * WP 6.6 and on newer WP (regression, K6 in docs/known-issues.md).
	 *
	 * @dataProvider station_blocks
	 *
	 * @param string $name Block name without the namespace.
	 */
	public function test_wrapper_class_appears_once( $name ) {
		$html  = ltrim( $this->render_at( $name, array( 'stationIndex' => 0 ) ) );
		$class = 'wp-block-radplapag-' . $name;

		// The player block puts its accent style first (get_block_wrapper_attributes()).
		$this->assertSame( 1, preg_match( '/^<div (?:style="[^"]*" )?class="([^"]*)"/', $html, $m ) );
		$this->assertSame( 1, count( array_keys( explode( ' ', $m[1] ), $class, true ) ) );
	}

	/**
	 * An invalid station index renders the «No weekly schedule» message.
	 */
	public function test_schedule_invalid_index() {
		$this->assertSame(
			'<div class="wp-block-radplapag-schedule"><div class="wp-block-group is-empty"><p>No weekly schedule for this station.</p></div></div>',
			self::render( 'schedule', array( 'stationIndex' => 99 ) )
		);
	}

	/**
	 * A station whose schedule has no slots renders the same message.
	 */
	public function test_schedule_without_slots() {
		$this->assertSame(
			'<div class="wp-block-radplapag-schedule"><div class="wp-block-group is-empty"><p>No weekly schedule for this station.</p></div></div>',
			self::render( 'schedule', array( 'stationIndex' => 0 ) )
		);
	}

	/**
	 * Puts a ten-minute news bulletin every hour of the week on the `Silent`
	 * station, the third one; at 10:55 on Wednesday, the 10:50 one is on air.
	 */
	private function schedule_hourly_news() {
		$news = $this->factory_rpp->program( 'News' );
		$day  = array();
		for ( $hour = 0; $hour < 24; $hour++ ) {
			$day[] = self::slot( $news, sprintf( '%02d:50', $hour ), sprintf( '%02d:00', ( $hour + 1 ) % 24 ) );
		}
		$this->schedules['Silent'] = array_fill_keys( array( 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday' ), $day );
	}

	/**
	 * The list items of the broadcast times of a programs list.
	 *
	 * @param string $html Rendered block.
	 * @return string[] Each `li`, whole.
	 */
	private static function list_items( $html ) {
		preg_match_all( '#<li .*?</li>#', $html, $matches );

		return $matches[0];
	}

	/**
	 * The programs list writes one list item per start and end, with the days
	 * grouped, and marks the group on air (ADR 0079).
	 */
	public function test_programs_list_groups_the_hourly_news() {
		$this->schedule_hourly_news();

		$items = self::list_items( $this->render_at( 'programs-list', array( 'stationIndex' => 2 ) ) );

		$expected = array();
		for ( $hour = 0; $hour < 24; $hour++ ) {
			$text       = sprintf( 'Monday to Sunday, %02d:50 to %02d:00', $hour, ( $hour + 1 ) % 24 );
			$expected[] = 10 === $hour
				? '<li class="wp-block-list-item is-live" style="font-size:0.875em;"><span>On Air</span>: ' . $text . '</li>'
				: '<li class="wp-block-list-item" style="font-size:0.875em;">' . $text . '</li>';
		}
		$this->assertSame( $expected, $items );
	}

	/**
	 * The separators of the days are translatable, with their context.
	 */
	public function test_programs_list_translates_the_day_separators() {
		$talk                      = $this->factory_rpp->program( 'Weekly' );
		$this->schedules['Silent'] = array();
		foreach ( array( 'monday', 'tuesday', 'wednesday', 'friday' ) as $day ) {
			$this->schedules['Silent'][ $day ] = array( self::slot( $talk, '20:00', '21:00' ) );
		}
		$translate = function ( $translation, $text, $context, $domain ) {
			if ( 'radio-player-page' !== $domain ) {
				return $translation;
			}
			if ( 'range of days' === $context ) {
				return '%1$s〜%2$s';
			}
			$formats = array(
				'list of days'            => '%1$s、%2$s',
				'list of days, last part' => '%1$s及%2$s',
				'broadcast time'          => '%2$s〜%3$s %1$s',
			);
			return $formats[ $context ] ?? $translation;
		};
		add_filter( 'gettext_with_context', $translate, 10, 4 );

		$items = self::list_items( $this->render_at( 'programs-list', array( 'stationIndex' => 2 ) ) );

		remove_filter( 'gettext_with_context', $translate, 10 );
		$this->assertSame( array( '<li class="wp-block-list-item" style="font-size:0.875em;">20:00〜21:00 Monday〜Wednesday及Friday</li>' ), $items );
	}

	/**
	 * A day separator translated with a placeholder too many falls back to the
	 * default instead of breaking the render.
	 */
	public function test_programs_list_ignores_a_bad_day_separator_translation() {
		$talk                      = $this->factory_rpp->program( 'Weekly' );
		$this->schedules['Silent'] = array();
		foreach ( array( 'monday', 'tuesday', 'wednesday', 'friday' ) as $day ) {
			$this->schedules['Silent'][ $day ] = array( self::slot( $talk, '20:00', '21:00' ) );
		}
		$translate = function ( $translation, $text, $context, $domain ) {
			if ( 'radio-player-page' !== $domain ) {
				return $translation;
			}
			return in_array( $context, array( 'range of days', 'list of days', 'list of days, last part', 'broadcast time' ), true ) ? '%1$s %2$s %3$s %4$s' : $translation;
		};
		add_filter( 'gettext_with_context', $translate, 10, 4 );

		$items = self::list_items( $this->render_at( 'programs-list', array( 'stationIndex' => 2 ) ) );

		remove_filter( 'gettext_with_context', $translate, 10 );
		$this->assertSame( array( '<li class="wp-block-list-item" style="font-size:0.875em;">Monday to Wednesday and Friday, 20:00 to 21:00</li>' ), $items );
	}

	/**
	 * An invalid station index renders the «No radio shows» message.
	 */
	public function test_programs_list_invalid_index() {
		$this->assertSame(
			'<div class="wp-block-radplapag-programs-list"><div class="wp-block-group is-empty"><p>No radio shows for this station.</p></div></div>',
			self::render( 'programs-list', array( 'stationIndex' => 99 ) )
		);
	}

	/**
	 * On the front, now playing prints nothing when nothing is on air or starting soon.
	 */
	public function test_now_playing_empty_on_front() {
		$this->assertSame( '', $this->render_at( 'now-playing', array( 'stationIndex' => 2 ) ) );
	}

	/**
	 * Translates the «label: value» separator of the blocks to «label — value» (K95).
	 *
	 * @param string $translation Translated text.
	 * @param string $text        Original text.
	 * @param string $context     Context.
	 * @param string $domain      Text domain.
	 * @return string
	 */
	public static function dash_separator( $translation, $text, $context, $domain ) {
		return 'radio-player-page' === $domain && '%1$s: %2$s' === $text && 'block label and value' === $context ? '%1$s — %2$s' : $translation;
	}

	/**
	 * Data for the separator test: block, attributes and the label and value it joins.
	 *
	 * @return array<string, array{string, array, string[]}>
	 */
	public function separator_cases() {
		return array(
			'now-playing'   => array( 'now-playing', array( 'stationIndex' => 0 ), array( 'On Air — <strong>', 'Up Next — <strong>' ) ),
			'schedule'      => array( 'schedule', array( 'stationIndex' => 0 ), array( '<span>On Air</span> — <span>Morning</span>' ) ),
			'programs-list' => array(
				'programs-list',
				array(
					'stationIndex' => 0,
					'showSchedule' => true,
				),
				array( '<span>On Air</span> — Wednesday' ),
			),
		);
	}

	/**
	 * The «: » between a label («On Air», «Up Next») and its value is part of a
	 * translatable string with context, so a translation can change it (K95).
	 *
	 * @dataProvider separator_cases
	 *
	 * @param string   $name     Block name without the namespace.
	 * @param array    $attrs    Block attributes.
	 * @param string[] $expected Fragments with the translated separator.
	 */
	public function test_label_separator_is_translatable( $name, array $attrs, array $expected ) {
		add_filter( 'gettext_with_context', array( self::class, 'dash_separator' ), 10, 4 );

		$html = $this->render_at( $name, $attrs );

		remove_filter( 'gettext_with_context', array( self::class, 'dash_separator' ), 10 );
		foreach ( $expected as $fragment ) {
			$this->assertStringContainsString( $fragment, $html );
		}
		$this->assertStringNotContainsString( 'On Air</span>: ', $html );
	}

	/**
	 * On the front, now playing prints nothing for an invalid station index.
	 */
	public function test_now_playing_invalid_index_on_front() {
		$this->assertSame( '', self::render( 'now-playing', array( 'stationIndex' => 99 ) ) );
	}

	/**
	 * In the editor preview (the block renderer route), an empty now playing prints a
	 * placeholder. The route is set in `query_vars['rest_route']` by hand, as the real
	 * routing does (rest_do_request() does not). Runs in its own process because
	 * REST_REQUEST is a constant.
	 *
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_now_playing_empty_in_block_renderer() {
		define( 'REST_REQUEST', true ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- WordPress core constant.
		$GLOBALS['wp']->query_vars['rest_route'] = '/wp/v2/block-renderer/radplapag/now-playing';
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$request = new WP_REST_Request( 'GET', '/wp/v2/block-renderer/radplapag/now-playing' );
		$request->set_param( 'context', 'edit' );
		$request->set_param( 'attributes', array( 'stationIndex' => 99 ) );

		$response = rest_do_request( $request );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame(
			'<div class="is-empty wp-block-radplapag-now-playing"><div class="wp-block-group" style="border: 1px dashed currentColor; opacity: 0.6; padding: 1em;"><p><em>On Air: nothing to show — this radio station has no radio show on air right now. On the site, this block stays empty until one starts.</em></p></div></div>',
			$response->get_data()['rendered']
		);
	}

	/**
	 * The four blocks, each rendering a station.
	 *
	 * @return array<string, array{string}>
	 */
	public function station_blocks() {
		$out = array();
		foreach ( array_keys( self::BLOCKS ) as $name ) {
			$out[ $name ] = array( $name );
		}

		return $out;
	}

	/**
	 * The player block cases (ADR 0096): «Main» (player page link, Morning on air)
	 * with its logo, without it, without the name and with its own accent; «Second»
	 * (no link, Early on air) and «Silent» (nothing on air), without images.
	 *
	 * @return array<string, array{string, array, bool}>
	 */
	public function player_attributes() {
		return array(
			'player-main-image.html'   => array( 'player-main-image.html', array( 'stationIndex' => 0 ), true ),
			'player-main-noimage.html' => array(
				'player-main-noimage.html',
				array(
					'stationIndex' => 0,
					'showImage'    => false,
				),
				true,
			),
			'player-main-notitle.html' => array(
				'player-main-notitle.html',
				array(
					'stationIndex' => 0,
					'showTitle'    => false,
				),
				true,
			),
			'player-main-accent.html'  => array(
				'player-main-accent.html',
				array(
					'stationIndex' => 0,
					'accentColor'  => '#123456',
				),
				false,
			),
			'player-second.html'       => array( 'player-second.html', array( 'stationIndex' => 1 ), false ),
			'player-silent.html'       => array( 'player-silent.html', array( 'stationIndex' => 2 ), false ),
		);
	}

	/**
	 * The player block markup for each case.
	 *
	 * @dataProvider player_attributes
	 *
	 * @param string $file  Snapshot file name.
	 * @param array  $attrs Block attributes.
	 * @param bool   $logo  Whether «Main» gets a station logo first.
	 */
	public function test_player_render( $file, array $attrs, $logo ) {
		if ( $logo ) {
			update_post_meta( $this->stations['Main'], 'radplapag_station_logo_id', $this->factory_rpp->image( 'Main logo' ) );
		}
		update_post_meta( $this->stations['Main'], 'radplapag_station_theme_color', 'blue' );
		update_post_meta( $this->stations['Main'], 'radplapag_station_stream_url', 'https://radio.example/live.mp3' );

		// Clock sets the minute with gmt_offset, so the offset depends on the real time;
		// WP 6.6 keeps the last `;` of the wrapper style and newer WP drops it.
		$html = preg_replace( '/"timezoneOffset":-?[0-9.]+/', '"timezoneOffset":{{OFFSET}}', self::without_unique_ids( $this->render_at( 'player', $attrs ) ) );
		$html = preg_replace( '/(--radplapag-player-accent:#[0-9A-Fa-f]{6});"/', '$1"', $html );
		Snapshot::assert_matches( $this, 'blocks/' . $file, $html, $this->factory_rpp->names() );
	}

	/**
	 * The markup without the number of the ids of wp_unique_id(), which counts the
	 * ids of the whole request.
	 *
	 * @param string $html Block markup.
	 * @return string
	 */
	private static function without_unique_ids( $html ) {
		return (string) preg_replace( '/wp-block-radplapag-player__name-[0-9]+/', 'wp-block-radplapag-player__name-{{ID}}', $html );
	}

	/**
	 * Two player blocks on a page describe their button with their own station name.
	 */
	public function test_player_buttons_are_described_by_their_own_name() {
		$html = $this->render_at( 'player', array( 'stationIndex' => 0 ) ) . $this->render_at( 'player', array( 'stationIndex' => 1 ) );

		preg_match_all( '/<p id="([^"]+)" class="wp-block-radplapag-player__name/', $html, $names );
		preg_match_all( '/aria-describedby="([^"]+)"/', $html, $described );
		$this->assertCount( 2, array_unique( $names[1] ) );
		$this->assertSame( $names[1], $described[1] );
	}

	/**
	 * The vertical block style reaches the card as the class of core (ADR 0099),
	 * and the registered styles are the vertical one (the default) and the
	 * horizontal one (ADR 0102).
	 */
	public function test_player_vertical_style() {
		$html = $this->render_at(
			'player',
			array(
				'stationIndex' => 0,
				'className'    => 'is-style-vertical',
			)
		);

		$this->assertMatchesRegularExpression( '/<div style="[^"]*" class="is-style-vertical wp-block-radplapag-player"/', $html );
		$this->assertSame(
			array( 'vertical', 'horizontal' ),
			array_column( WP_Block_Type_Registry::get_instance()->get_registered( 'radplapag/player' )->styles, 'name' )
		);
	}

	/**
	 * The horizontal block style reaches the card as the class of core (ADR 0102).
	 */
	public function test_player_horizontal_style() {
		$html = $this->render_at(
			'player',
			array(
				'stationIndex' => 0,
				'className'    => 'is-style-horizontal',
			)
		);

		$this->assertMatchesRegularExpression( '/<div style="[^"]*" class="is-style-horizontal wp-block-radplapag-player"/', $html );
	}

	/**
	 * An invalid accent color falls back to the accent of the color scheme.
	 */
	public function test_player_ignores_an_invalid_accent() {
		$html = $this->render_at(
			'player',
			array(
				'stationIndex' => 0,
				'accentColor'  => 'red; background: url(x)',
			)
		);

		$this->assertMatchesRegularExpression( '/style="--radplapag-player-accent:#FFFFFF;?"/', $html );
		$this->assertStringNotContainsString( 'url(x)', $html );
	}

	/**
	 * The radio show on air follows the «On Air» chip, with the rerun mark after the
	 * name; the context carries it for the view script (ADR 0099).
	 */
	public function test_player_marks_a_rerun_on_air() {
		$this->schedules['Second']['wednesday'][0]['is_rerun'] = true;

		$html = $this->render_at( 'player', array( 'stationIndex' => 1 ) );

		$this->assertStringContainsString(
			'<span data-wp-bind--hidden="!context.onAirName"><span class="wp-block-radplapag-player__chip">On Air</span> <strong data-wp-text="context.onAirName">Early</strong><span data-wp-bind--hidden="!context.onAirRerun"> (Rerun)</span></span>',
			$html
		);
		$this->assertStringContainsString( '"onAirName":"Early","onAirRerun":true', $html );
	}

	/**
	 * Names with quotes and markup are escaped in the card and in its context, which
	 * decodes back to the text, with the stored entities decoded once (K21).
	 */
	public function test_player_escapes_names() {
		wp_update_post(
			array(
				'ID'         => $this->stations['Second'],
				'post_title' => 'O\'Brien\'s <b>FM</b> & "Co"',
			)
		);

		$html = $this->render_at( 'player', array( 'stationIndex' => 1 ) );

		$this->assertStringNotContainsString( '<b>', $html );
		$this->assertSame( 1, preg_match( "/data-wp-context='([^']*)'/", $html, $m ) );
		$context = json_decode( html_entity_decode( $m[1], ENT_QUOTES ), true );
		$this->assertSame( 'O\'Brien\'s <b>FM</b> & "Co"', $context['name'] );
	}

	/**
	 * Without a station the player block prints nothing on the front (as K48).
	 */
	public function test_player_empty_on_front() {
		$this->assertSame( '', $this->render_at( 'player', array( 'stationIndex' => 99 ) ) );
	}

	/**
	 * In the block renderer route of the editor preview, the player block without a
	 * station shows its notice.
	 *
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_player_empty_in_block_renderer() {
		define( 'REST_REQUEST', true ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- WordPress core constant.
		$GLOBALS['wp']->query_vars['rest_route'] = '/wp/v2/block-renderer/radplapag/player';
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$request = new WP_REST_Request( 'GET', '/wp/v2/block-renderer/radplapag/player' );
		$request->set_param( 'context', 'edit' );
		$request->set_param( 'attributes', array( 'stationIndex' => 99 ) );

		$response = rest_do_request( $request );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame(
			'<div class="is-empty wp-block-radplapag-player"><p><em>Radio Player: choose a published radio station. On the site, this block stays empty until then.</em></p></div>',
			$response->get_data()['rendered']
		);
	}

	/**
	 * The content of a page read through REST never carries the editor notice of a
	 * player block without a station, for a visitor or an editor (as K48).
	 *
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_player_rest_content_has_no_editor_notice() {
		$page_id = self::factory()->post->create(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_content' => '<!-- wp:radplapag/player {"stationIndex":99} /-->',
			)
		);
		$editor  = self::factory()->user->create( array( 'role' => 'editor' ) );

		define( 'REST_REQUEST', true ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- WordPress core constant.
		$GLOBALS['wp']->query_vars['rest_route'] = '/wp/v2/pages/' . $page_id;

		foreach ( array(
			0       => 'view',
			$editor => 'edit',
		) as $user_id => $context ) {
			wp_set_current_user( $user_id );
			$request = new WP_REST_Request( 'GET', '/wp/v2/pages/' . $page_id );
			$request->set_param( 'context', $context );

			$response = rest_do_request( $request );

			$this->assertSame( 200, $response->get_status(), $context );
			$this->assertSame( '', trim( $response->get_data()['content']['rendered'] ), $context );
		}
	}

	/**
	 * Expected registration of each block (SPEC.md §3.5).
	 *
	 * @return array<string, array{string, array}>
	 */
	public function registered_blocks() {
		return array(
			'schedule'      => array(
				'schedule',
				array(
					'stationId'               => array(
						'type'    => 'number',
						'default' => 0,
					),
					'stationIndex'            => array(
						'type'    => 'number',
						'default' => 0,
					),
					'dayOrder'                => array(
						'type'    => 'string',
						'default' => 'current_first',
					),
					'showDescription'         => array(
						'type'    => 'boolean',
						'default' => true,
					),
					'showExtendedDescription' => array(
						'type'    => 'boolean',
						'default' => false,
					),
					'headingLevel'            => array(
						'type'    => 'number',
						'default' => 2,
					),
				),
			),
			'programs-list' => array(
				'programs-list',
				array(
					'stationId'               => array(
						'type'    => 'number',
						'default' => 0,
					),
					'stationIndex'            => array(
						'type'    => 'number',
						'default' => 0,
					),
					'showImage'               => array(
						'type'    => 'boolean',
						'default' => true,
					),
					'showDescription'         => array(
						'type'    => 'boolean',
						'default' => true,
					),
					'showExtendedDescription' => array(
						'type'    => 'boolean',
						'default' => true,
					),
					'showSchedule'            => array(
						'type'    => 'boolean',
						'default' => true,
					),
					'headingLevel'            => array(
						'type'    => 'number',
						'default' => 2,
					),
				),
			),
			'now-playing'   => array(
				'now-playing',
				array(
					'stationId'    => array(
						'type'    => 'number',
						'default' => 0,
					),
					'stationIndex' => array(
						'type'    => 'number',
						'default' => 0,
					),
					'showLogo'     => array(
						'type'    => 'boolean',
						'default' => true,
					),
					'headingLevel' => array(
						'type'    => 'number',
						'default' => 2,
					),
				),
			),
		);
	}

	/**
	 * Each block is registered with apiVersion 3, its attributes and defaults, the shared
	 * supports, a server render and its editor script.
	 *
	 * @dataProvider registered_blocks
	 *
	 * @param string $name       Block name without the namespace.
	 * @param array  $attributes Expected own attributes.
	 */
	public function test_block_registration( $name, array $attributes ) {
		$type = WP_Block_Type_Registry::get_instance()->get_registered( 'radplapag/' . $name );

		$this->assertNotNull( $type );
		$this->assertSame( 3, $type->api_version );
		$this->assertSame( 'widgets', $type->category );
		// Block supports add their own attributes (style, className…), which vary by WP version.
		$this->assertSame( $attributes, array_intersect_key( $type->attributes, $attributes ) );
		$this->assertSame(
			array(
				'typography' => array(
					'fontSize'   => true,
					'lineHeight' => true,
				),
				'spacing'    => array(
					'margin'  => true,
					'padding' => true,
				),
				'color'      => array(
					'text'       => true,
					'background' => true,
				),
				'html'       => false,
			),
			$type->supports
		);
		$this->assertTrue( $type->is_dynamic() );
		$this->assertSame( array( 'radplapag-' . $name . '-editor-script' ), $type->editor_script_handles );
	}

	/**
	 * The schedule and programs list blocks render through named callbacks; now playing
	 * through its render.php file.
	 */
	public function test_render_callbacks() {
		$registry = WP_Block_Type_Registry::get_instance();

		$this->assertSame( 'radplapag_render_schedule_block', $registry->get_registered( 'radplapag/schedule' )->render_callback );
		$this->assertSame( 'radplapag_render_programs_list_block', $registry->get_registered( 'radplapag/programs-list' )->render_callback );
		$this->assertInstanceOf( \Closure::class, $registry->get_registered( 'radplapag/now-playing' )->render_callback );
		$this->assertInstanceOf( \Closure::class, $registry->get_registered( 'radplapag/player' )->render_callback );
	}

	/**
	 * The player block is registered with apiVersion 3, its attributes and defaults,
	 * the shared supports plus the Interactivity API, a server render, its editor
	 * script and its style (ADR 0096).
	 */
	public function test_player_block_registration() {
		$type = WP_Block_Type_Registry::get_instance()->get_registered( 'radplapag/player' );

		$this->assertNotNull( $type );
		$this->assertSame( 3, $type->api_version );
		$this->assertSame( 'widgets', $type->category );
		$attributes = array(
			'stationId'    => array(
				'type'    => 'number',
				'default' => 0,
			),
			'stationIndex' => array(
				'type'    => 'number',
				'default' => 0,
			),
			'showImage'    => array(
				'type'    => 'boolean',
				'default' => true,
			),
			'showTitle'    => array(
				'type'    => 'boolean',
				'default' => true,
			),
			'accentColor'  => array(
				'type'    => 'string',
				'default' => '',
			),
		);
		$this->assertSame( $attributes, array_intersect_key( $type->attributes, $attributes ) );
		$this->assertSame(
			array(
				'typography'    => array(
					'fontSize'   => true,
					'lineHeight' => true,
				),
				'spacing'       => array(
					'margin'  => true,
					'padding' => true,
				),
				'color'         => array(
					'text'       => true,
					'background' => true,
				),
				'html'          => false,
				'interactivity' => true,
			),
			$type->supports
		);
		$this->assertTrue( $type->is_dynamic() );
		$this->assertSame( array( 'radplapag-player-editor-script' ), $type->editor_script_handles );
		$this->assertSame( array( 'radplapag-player-style' ), $type->style_handles );
	}

	/**
	 * Each editor script gets `{ stations: [ { label } ] }` in station order, with
	 * «Radio Station N» for a station without title.
	 */
	public function test_editor_data() {
		$untitled = $this->factory_rpp->station( '', array( 'menu_order' => 3 ) );
		$this->assertGreaterThan( 0, $untitled );

		foreach ( self::BLOCKS as $name => $object ) {
			$handle = 'radplapag-' . $name . '-editor-script';
			wp_scripts()->add_data( $handle, 'data', '' );
		}

		do_action( 'enqueue_block_editor_assets' ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- WordPress core hook.

		$expected = wp_json_encode(
			array(
				'stations' => array(
					array(
						'label' => 'Main',
						'id'    => $this->stations['Main'],
					),
					array(
						'label' => 'Second',
						'id'    => $this->stations['Second'],
					),
					array(
						'label' => 'Silent',
						'id'    => $this->stations['Silent'],
					),
					array(
						'label' => 'Radio Station 4',
						'id'    => $untitled,
					),
				),
			)
		);
		foreach ( self::BLOCKS as $name => $object ) {
			$this->assertSame(
				'var ' . $object . ' = ' . $expected . ';',
				wp_scripts()->get_data( 'radplapag-' . $name . '-editor-script', 'data' ),
				$name
			);
		}
	}

	/**
	 * Without its editor script registered, a block adds no editor data.
	 */
	public function test_editor_data_needs_registered_script() {
		foreach ( self::BLOCKS as $name => $object ) {
			$handle = 'radplapag-' . $name . '-editor-script';
			$script = wp_scripts()->query( $handle, 'registered' );
			wp_deregister_script( $handle );

			call_user_func( 'radplapag_enqueue_' . str_replace( '-', '_', $name ) . '_block_editor_assets' );

			$this->assertFalse( wp_scripts()->query( $handle, 'registered' ), $name );
			wp_scripts()->registered[ $handle ] = $script;
		}
	}
}
