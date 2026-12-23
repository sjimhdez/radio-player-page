<?php
/**
 * Server-side render for the Radio Player block.
 *
 * Wired via the "render" key in block.json, inside an anonymous function for the same
 * reasons as blocks/now-playing/render.php: a named function would be redeclared the
 * second time the block renders in a request, and the variables stay out of WordPress
 * Coding Standards' "global variable" scope.
 *
 * The card carries the data of its view script in the Interactivity API context
 * (wp_interactivity_data_wp_context(), which escapes it) and the translated texts in
 * the state of the radplapag/player namespace: WP 6.6 cannot translate script modules
 * (ADR 0096). The radio show on air is also printed, so it shows before the script runs;
 * the script recalculates it every minute (data-wp-init), so a cached page stays right.
 *
 * The state also carries the stopped values of what the store derives for each card
 * (button name, busy, playing, status text): core processes the directives here with
 * them, so the server HTML is the stopped card, and the getters of the view script
 * take their place once it runs. Without the script the button stays inert.
 *
 * @package radio-player-page
 * @since 3.8.0
 *
 * @var array<string, mixed> $attributes Block attributes.
 * @var string               $content    Block content (empty for dynamic).
 * @var WP_Block             $block      Block instance.
 */

defined( 'ABSPATH' ) || exit;

( function ( $attributes ) {
	$station_id    = (int) ( $attributes['stationId'] ?? 0 );
	$station_index = (int) ( $attributes['stationIndex'] ?? 0 );
	$station_index = $station_id > 0 ? \RadioPlayerPage\Data\Stations::block_index( radplapag_get_stations(), $station_id, $station_index ) : $station_index;
	$show_image    = (bool) ( $attributes['showImage'] ?? true );
	$show_title    = (bool) ( $attributes['showTitle'] ?? true );
	$show_link     = (bool) ( $attributes['showLink'] ?? true );
	$accent_color  = \RadioPlayerPage\Player\Css_Color::sanitize( (string) ( $attributes['accentColor'] ?? '' ) );
	$on_air_color  = \RadioPlayerPage\Player\Css_Color::sanitize( (string) ( $attributes['onAirColor'] ?? '' ) );
	$config        = radplapag_get_config();
	$stations      = isset( $config['stations'] ) && is_array( $config['stations'] ) ? $config['stations'] : array();

	if ( $station_index < 0 || $station_index >= count( $stations ) ) {
		// Only the editor preview gets the notice; other REST responses print nothing, as the front does (K48).
		$rest_route = isset( $GLOBALS['wp']->query_vars['rest_route'] ) ? (string) $GLOBALS['wp']->query_vars['rest_route'] : '';
		if ( ! defined( 'REST_REQUEST' ) || ! REST_REQUEST || 0 !== strpos( $rest_route, '/wp/v2/block-renderer/radplapag/player' ) ) {
			return;
		}

		echo '<div ' . wp_kses_post( get_block_wrapper_attributes( array( 'class' => 'is-empty' ) ) ) . '>' .
			'<p><em>' . esc_html__( 'Radio Player: choose a published radio station. On the site, this block stays empty until then.', 'radio-player-page' ) . '</em></p>' .
			'</div>';
		return;
	}

	$data   = \RadioPlayerPage\WP\Player_Block::data( $stations[ $station_index ] );
	$accent = $accent_color ? $accent_color : $data['accent'];

	$on_air_label = __( 'On Air', 'radio-player-page' );
	$rerun_label  = __( '(Rerun)', 'radio-player-page' );

	$play_label = _x( 'Play', 'button: play the live stream', 'radio-player-page' );

	wp_interactivity_state(
		'radplapag/player',
		array(
			'buttonLabel' => $play_label,
			'isBusy'      => false,
			'isPlaying'   => false,
			'statusText'  => '',
			'texts'       => array(
				'play'          => $play_label,
				'pause'         => _x( 'Pause', 'button: pause the live stream', 'radio-player-page' ),
				'connecting'    => __( 'Connecting...', 'radio-player-page' ),
				'error'         => __( 'Unable to play the stream. Try again later.', 'radio-player-page' ),
			),
		)
	);

	$context = array(
		'streamUrl'      => $data['streamUrl'],
		'name'           => $data['name'],
		'logoUrl'        => $data['logoUrl'],
		'schedule'       => $data['schedule'],
		'programs'       => $data['programs'],
		'timezone'       => $data['timezone'],
		'timezoneOffset' => $data['timezoneOffset'],
		'onAirName'      => null === $data['onAir'] ? '' : $data['onAir']['name'],
		'onAirRerun'     => null !== $data['onAir'] && $data['onAir']['isRerun'],
		'status'         => 'stopped',
		'error'          => false,
	);

	// The button is described by the station name: a page may have several Play buttons.
	$name_id = wp_unique_id( 'wp-block-radplapag-player__name-' );
	// The image links to the player page whenever the icon does (ADR 0107).
	$has_link = $show_link && '' !== $data['playerPageUrl'];
	// The size goes inline too: classic themes prepend their own to the image style (Twenty Twenty-One). The variables let a block style change it (ADR 0099).
	$image_attributes = array(
		'alt'   => '',
		'style' => 'width: var(--radplapag-player-image-width, 64px); height: var(--radplapag-player-image-height, 64px); max-width: none;',
	);
	// The icon takes black or white, whichever contrasts more with the accent (ADR 0114). The chip color, when chosen, goes after them; the stylesheet keeps the red without it (ADR 0113).
	$wrapper = get_block_wrapper_attributes( array( 'style' => '--radplapag-player-accent:' . $accent . ';--radplapag-player-icon:' . \RadioPlayerPage\Player\Theme_Colors::icon_for( $accent ) . ';' . ( $on_air_color ? '--radplapag-player-on-air:' . $on_air_color . ';' : '' ) ) );
	// phpcs:disable Squiz.ControlStructures.ControlSignature.NewlineAfterOpenBrace -- Inline markup: a line break here would change the block's HTML output.
	?>
	<div <?php echo wp_kses_post( $wrapper ); ?> data-wp-interactive="radplapag/player" data-wp-init="callbacks.startOnAir" <?php echo wp_interactivity_data_wp_context( $context ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Core encodes the context as JSON and escapes it for the attribute. ?>>
		<?php if ( $show_image && $data['imageId'] > 0 ) : ?>
			<?php // With the link, the image is a shortcut for the pointer, out of the tab order and of the accessibility tree: the icon after the button is the named link (ADR 0107). ?>
			<figure class="wp-block-radplapag-player__image"><?php if ( $has_link ) : ?><a class="wp-block-radplapag-player__image-link" href="<?php echo esc_url( $data['playerPageUrl'] ); ?>" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true"><?php endif; ?><?php echo wp_get_attachment_image( $data['imageId'], 'medium', false, $image_attributes ); ?><?php if ( $has_link ) : ?><span class="wp-block-radplapag-player__image-icon"></span></a><?php endif; ?></figure>
		<?php endif; ?>
		<div class="wp-block-radplapag-player__info">
			<p id="<?php echo esc_attr( $name_id ); ?>" class="wp-block-radplapag-player__name<?php echo $show_title ? '' : ' wp-block-radplapag-player__visually-hidden'; ?>"><?php echo esc_html( $data['name'] ); ?></p>
			<?php // The «On Air» chip takes the place of a «label: value» format (ADR 0099): the script only changes the name and the rerun mark. ?>
			<p class="wp-block-radplapag-player__on-air"><span data-wp-bind--hidden="!context.onAirName"><span class="wp-block-radplapag-player__chip"><?php echo esc_html( $on_air_label ); ?></span> <strong data-wp-text="context.onAirName"><?php echo esc_html( $context['onAirName'] ); ?></strong><span data-wp-bind--hidden="!context.onAirRerun"> <?php echo esc_html( $rerun_label ); ?></span></span></p>
		</div>
		<button type="button" class="wp-block-radplapag-player__button" aria-label="<?php echo esc_attr( $play_label ); ?>" aria-describedby="<?php echo esc_attr( $name_id ); ?>" data-wp-on--click="actions.toggle" data-wp-bind--aria-label="state.buttonLabel" data-wp-bind--aria-busy="state.isBusy" data-wp-class--is-connecting="state.isBusy" data-wp-class--is-playing="state.isPlaying"><span class="wp-block-radplapag-player__icon" aria-hidden="true"></span></button>
		<?php if ( $has_link ) : ?>
			<?php // An icon with the name hidden to the eye, right after the button, so focus goes from one to the other (ADR 0099). ?>
			<a class="wp-block-radplapag-player__link" href="<?php echo esc_url( $data['playerPageUrl'] ); ?>" target="_blank" rel="noopener noreferrer"><span class="wp-block-radplapag-player__link-icon" aria-hidden="true"></span><span class="wp-block-radplapag-player__visually-hidden"><?php esc_html_e( 'Open player page', 'radio-player-page' ); ?> <?php esc_html_e( '(opens in a new tab)', 'radio-player-page' ); ?></span></a>
		<?php endif; ?>
		<?php // Hidden to the eye but for an error: «Connecting...» is still announced, and the button shows it. ?>
		<p class="wp-block-radplapag-player__status" role="status" data-wp-text="state.statusText" data-wp-class--is-error="context.error"></p>
	</div>
	<?php
	// phpcs:enable Squiz.ControlStructures.ControlSignature.NewlineAfterOpenBrace
} )( $attributes );
