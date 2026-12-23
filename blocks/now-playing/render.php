<?php
/**
 * Server-side render for the Now Playing block.
 *
 * Wired via the "render" key in block.json. WordPress core requires this file directly
 * (not require_once) on every render, inside a closure that already exposes $attributes,
 * $content, and $block. Deliberately wrapped in an anonymous function (not a named one): a
 * named function here would be redeclared — and fatal — the second time the block renders in
 * the same request (e.g. content + excerpt generation on the front end); an anonymous function
 * has no name to collide with, and keeps these variables out of WordPress Coding Standards'
 * "global variable" scope.
 *
 * Each piece of output is escaped right at the point it's echoed — not built into a combined
 * string first — since the escaping sniff can't verify safety through an intermediate
 * variable. get_block_wrapper_attributes() already returns an attribute-escaped string, but
 * WPCS's EscapeOutput sniff doesn't recognize it as an escaping function, so it's wrapped in
 * wp_kses_post() (safe here: the string has no tags for wp_kses to touch) purely to satisfy
 * the sniff.
 *
 * @package radio-player-page
 * @since 3.4.0
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Block content (empty for dynamic).
 * @var WP_Block $block      Block instance.
 */

defined( 'ABSPATH' ) || exit;

( function ( $attributes ) {
	$station_id    = (int) ( $attributes['stationId'] ?? 0 );
	$station_index = (int) ( $attributes['stationIndex'] ?? 0 );
	$station_index = $station_id > 0 ? \RadioPlayerPage\Data\Stations::block_index( radplapag_get_stations(), $station_id, $station_index ) : $station_index;
	$show_logo     = (bool) ( $attributes['showLogo'] ?? true );
	$heading_level = (int) ( $attributes['headingLevel'] ?? 2 );
	$heading_level = ( $heading_level >= 2 && $heading_level <= 6 ) ? $heading_level : 2;
	$on_air_color  = \RadioPlayerPage\Player\Css_Color::sanitize( (string) ( $attributes['onAirColor'] ?? '' ) );
	$now_playing   = radplapag_get_now_playing_for_station( $station_index );

	if ( null === $now_playing || null === $now_playing['current'] ) {
		// Only the editor preview gets the notice; other REST responses print nothing, as the front does (K48).
		$rest_route = isset( $GLOBALS['wp']->query_vars['rest_route'] ) ? (string) $GLOBALS['wp']->query_vars['rest_route'] : '';
		if ( ! defined( 'REST_REQUEST' ) || ! REST_REQUEST || 0 !== strpos( $rest_route, '/wp/v2/block-renderer/radplapag/now-playing' ) ) {
			return;
		}

		echo '<div ' . wp_kses_post( get_block_wrapper_attributes( array( 'class' => 'is-empty' ) ) ) . '>' .
			'<div class="wp-block-group">' .
			'<p><em>' . esc_html__( 'On Air: nothing to show — this radio station has no radio show on air right now. On the site, this block stays empty until one starts.', 'radio-player-page' ) . '</em></p>' .
			'</div>' .
			'</div>';
		return;
	}

	$current          = $now_playing['current'];
	$upcoming         = $now_playing['upcoming'];
	$station_page_url = $now_playing['station_page_url'];
	$link_attributes  = '' === $station_page_url ? '' : ' href="' . esc_url( $station_page_url ) . '" target="_blank" rel="noopener noreferrer"';
	$rerun            = ' <span class="wp-block-radplapag-now-playing__rerun">' . esc_html__( '(Rerun)', 'radio-player-page' ) . '</span>';
	$heading_tag      = 'h' . $heading_level;
	// The chip color, when chosen; the stylesheet keeps the red without it (ADR 0113).
	$wrapper = get_block_wrapper_attributes( $on_air_color ? array( 'style' => '--radplapag-now-playing-on-air:' . $on_air_color . ';' ) : array() );
	// The «On Air» chip and the «Up Next» label each have an element of their own, apart
	// from the name: the card does not use the «label: value» format (ADR 0110).
	?>
	<div <?php echo wp_kses_post( $wrapper ); ?>>
		<article class="wp-block-group wp-block-radplapag-now-playing__current" data-program-id="<?php echo esc_attr( $current['id'] ); ?>">
			<?php if ( $show_logo && $current['logo_id'] > 0 ) : ?>
				<?php
				$image = wp_get_attachment_image(
					$current['logo_id'],
					'medium',
					false,
					array( 'alt' => esc_attr( '' !== $current['name'] ? $current['name'] : __( 'Radio show image', 'radio-player-page' ) ) )
				);
				?>
				<figure class="wp-block-image wp-block-radplapag-now-playing__image"><?php echo '' !== $link_attributes ? '<a' . $link_attributes . '>' . $image . '</a>' : $image; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- The image comes from wp_get_attachment_image() and the link attributes are escaped above. ?></figure>
			<?php endif; ?>
			<p class="wp-block-paragraph wp-block-radplapag-now-playing__meta"><span class="wp-block-radplapag-now-playing__chip"><?php esc_html_e( 'On Air', 'radio-player-page' ); ?></span> <span class="wp-block-radplapag-now-playing__time"><?php echo esc_html( $current['time_range'] ); ?></span></p>
			<<?php echo esc_html( $heading_tag ); ?> class="wp-block-title wp-block-radplapag-now-playing__name"><?php echo '' !== $link_attributes ? '<a' . $link_attributes . '>' . esc_html( $current['name'] ) . '</a>' : esc_html( $current['name'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- The link attributes are escaped above. ?><?php echo empty( $current['is_rerun'] ) ? '' : $rerun; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped above. ?></<?php echo esc_html( $heading_tag ); ?>>
		</article>
		<?php if ( null !== $upcoming ) : ?>
			<article class="wp-block-group wp-block-radplapag-now-playing__upcoming" data-program-id="<?php echo esc_attr( $upcoming['id'] ); ?>">
				<p class="wp-block-paragraph wp-block-radplapag-now-playing__meta"><span class="wp-block-radplapag-now-playing__label"><?php esc_html_e( 'Up Next', 'radio-player-page' ); ?></span> <span class="wp-block-radplapag-now-playing__time"><?php echo esc_html( $upcoming['time_range'] ); ?></span></p>
				<<?php echo esc_html( $heading_tag ); ?> class="wp-block-title wp-block-radplapag-now-playing__name"><?php echo esc_html( $upcoming['name'] ); ?><?php echo empty( $upcoming['is_rerun'] ) ? '' : $rerun; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped above. ?></<?php echo esc_html( $heading_tag ); ?>>
			</article>
		<?php endif; ?>
	</div>
	<?php
} )( $attributes );
