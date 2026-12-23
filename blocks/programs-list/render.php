<?php
/**
 * Server-side render for the Programs List block.
 *
 * @package radio-player-page
 * @since 3.3.0
 */

defined( 'ABSPATH' ) || exit;

/**
 * Render callback for the Programs List block.
 *
 * Outputs semantic HTML; its design comes from the block stylesheet (ADR 0106
 * and 0112), which the theme and the block controls can override.
 *
 * @package radio-player-page
 * @since 3.3.0
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Block content (empty for dynamic).
 * @param WP_Block $block      Block instance.
 * @return string HTML output.
 */
function radplapag_render_programs_list_block( $attributes, $content, $block ) { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.FoundAfterLastUsed -- Signature fixed by render_callback.
	$station_id                = (int) ( $attributes['stationId'] ?? 0 );
	$station_index             = (int) ( $attributes['stationIndex'] ?? 0 );
	$station_index             = $station_id > 0 ? \RadioPlayerPage\Data\Stations::block_index( radplapag_get_stations(), $station_id, $station_index ) : $station_index;
	$show_image                = (bool) ( $attributes['showImage'] ?? true );
	$show_description          = (bool) ( $attributes['showDescription'] ?? true );
	$show_extended_description = (bool) ( $attributes['showExtendedDescription'] ?? true );
	$show_schedule             = (bool) ( $attributes['showSchedule'] ?? true );
	$heading_level             = (int) ( $attributes['headingLevel'] ?? 2 );
	$heading_level             = ( $heading_level >= 2 && $heading_level <= 6 ) ? $heading_level : 2;
	$on_air_color              = \RadioPlayerPage\Player\Css_Color::sanitize( (string) ( $attributes['onAirColor'] ?? '' ) );
	// The chip color, when chosen; the stylesheet keeps the red without it (ADR 0113).
	$wrapper_attributes = get_block_wrapper_attributes( $on_air_color ? array( 'style' => '--radplapag-programs-list-on-air:' . $on_air_color . ';' ) : array() );

	$programs = radplapag_get_programs_list_for_station( $station_index );

	if ( null === $programs || ! is_array( $programs ) || count( $programs ) === 0 ) {
		return '<div ' . $wrapper_attributes . '>' .
			'<div class="wp-block-group is-empty"><p>' . esc_html__( 'No radio shows for this station.', 'radio-player-page' ) . '</p></div>' .
			'</div>';
	}

	$day_labels = radplapag_get_schedule_day_keys_and_labels()['day_labels'];
	/* translators: Range of three or more consecutive days, as in "Monday to Friday". %1$s: First day, %2$s: Last day. */
	$range_format = _x( '%1$s to %2$s', 'range of days', 'radio-player-page' );
	/* translators: Joins the days or day ranges of one broadcast time, as in "Monday, Wednesday"; the last one is joined with "list of days, last part". %1$s: The days so far, %2$s: The next day or range. */
	$list_format = _x( '%1$s, %2$s', 'list of days', 'radio-player-page' );
	/* translators: Joins the last day or day range of one broadcast time, as in "Monday and Wednesday" or "Monday to Wednesday and Friday". %1$s: The days so far, %2$s: The last day or range. */
	$last_format = _x( '%1$s and %2$s', 'list of days, last part', 'radio-player-page' );
	/* translators: One broadcast time of a radio show, as in "Monday to Friday, 08:00 to 09:00". %1$s: The days, %2$s: Start time, %3$s: End time, both as HH:MM (24-hour). */
	$time_format = _x( '%1$s, %2$s to %3$s', 'broadcast time', 'radio-player-page' );

	$html  = '<div ' . $wrapper_attributes . '>';
	$total = count( $programs );
	$index = 0;

	foreach ( $programs as $prog ) {
		++$index;
		$id          = (string) ( $prog['id'] ?? '' );
		$name        = (string) ( $prog['name'] ?? '' );
		$logo_id     = (int) ( $prog['logo_id'] ?? 0 );
		$description = $prog['description'] ?? null;
		$ext_desc    = $prog['extended_description'] ?? null;
		$slots       = is_array( $prog['slots'] ?? null ) ? $prog['slots'] : array();

		// One item per start and end, with its days grouped (ADR 0079).
		$groups  = \RadioPlayerPage\Schedule\Broadcast_Times::group( $slots );
		$on_air  = in_array( true, array_column( $groups, 'is_live' ), true );
		$heading = esc_html( '' !== $name ? $name : '—' );
		if ( $on_air ) {
			// The chip marks the radio show, with its broadcast times or without them (ADR 0112).
			$heading = '<span class="wp-block-radplapag-programs-list__chip">' . esc_html__( 'On Air', 'radio-player-page' ) . '</span> ' . $heading;
		}

		$html .= '<article class="wp-block-group"' . ( '' !== $id ? ' data-program-id="' . esc_attr( $id ) . '"' : '' ) . '>';

		$html .= '<h' . $heading_level . ' class="wp-block-title">' . $heading . '</h' . $heading_level . '>';

		if ( $show_image && $logo_id > 0 ) {
			$img_alt = '' !== $name ? $name : __( 'Radio show image', 'radio-player-page' );
			$html   .= '<figure class="wp-block-image has-small-padding-bottom">' . wp_get_attachment_image(
				$logo_id,
				'medium',
				false,
				array( 'alt' => esc_attr( $img_alt ) )
			) . '</figure>';
		}

		if ( $show_description && null !== $description && '' !== $description ) {
			$html .= '<div class="wp-block-group"><p class="wp-block-paragraph">' . esc_html( $description ) . '</p></div>';
		}

		if ( $show_extended_description && null !== $ext_desc && '' !== $ext_desc ) {
			$html .= '<div class="wp-block-group"><p class="wp-block-paragraph">' . nl2br( esc_html( $ext_desc ) ) . '</p></div>';
		}

		if ( $show_schedule && ! empty( $groups ) ) {
			$html .= '<ul class="wp-block-list">';
			foreach ( $groups as $group ) {
				$days      = \RadioPlayerPage\Schedule\Broadcast_Times::format_days( $group['days'], $day_labels, $range_format, $list_format, $last_format );
				$slot_text = \RadioPlayerPage\Schedule\Broadcast_Times::format_time( $days, $group['time_range'], $time_format );
				$html     .= '<li class="wp-block-list-item' . ( $group['is_live'] ? ' is-live' : '' ) . '">' . esc_html( $slot_text ) . '</li>';
			}
			$html .= '</ul>';
		}

		$html .= '</article>';

		if ( $index < $total ) {
			$html .= '<hr class="wp-block-separator" />';
		}
	}

	$html .= '</div>';

	return $html;
}
