<?php
/**
 * Server-side render for the Radio Schedule block.
 *
 * @package radio-player-page
 * @since 3.3.0
 */

defined( 'ABSPATH' ) || exit;

/**
 * Render callback for the Radio Schedule block.
 *
 * Outputs the schedule as a card (ADR 0111); its look comes from the block
 * stylesheet (ADR 0106), which the theme and the block controls can override.
 *
 * @package radio-player-page
 * @since 3.3.0
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Block content (empty for dynamic).
 * @param WP_Block $block      Block instance.
 * @return string HTML output.
 */
function radplapag_render_schedule_block( $attributes, $content, $block ) { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.FoundAfterLastUsed -- Signature fixed by render_callback.
	$station_id                = (int) ( $attributes['stationId'] ?? 0 );
	$station_index             = (int) ( $attributes['stationIndex'] ?? 0 );
	$station_index             = $station_id > 0 ? \RadioPlayerPage\Data\Stations::block_index( radplapag_get_stations(), $station_id, $station_index ) : $station_index;
	$day_order                 = ( $attributes['dayOrder'] ?? '' ) === 'natural' ? 'natural' : 'current_first';
	$show_description          = (bool) ( $attributes['showDescription'] ?? true );
	$show_extended_description = (bool) ( $attributes['showExtendedDescription'] ?? false );
	$heading_level             = (int) ( $attributes['headingLevel'] ?? 2 );
	$heading_level             = ( $heading_level >= 2 && $heading_level <= 6 ) ? $heading_level : 2;
	$data                      = radplapag_get_schedule_for_station( $station_index, $day_order );
	$on_air_color              = \RadioPlayerPage\Player\Css_Color::sanitize( (string) ( $attributes['onAirColor'] ?? '' ) );
	// The chip color, when chosen; the stylesheet keeps the red without it (ADR 0113).
	$wrapper_attributes = get_block_wrapper_attributes( $on_air_color ? array( 'style' => '--radplapag-schedule-on-air:' . $on_air_color . ';' ) : array() );

	if ( null === $data ) {
		return '<div ' . $wrapper_attributes . '>' .
			'<div class="wp-block-group is-empty">' .
			'<p>' . esc_html__( 'No weekly schedule for this station.', 'radio-player-page' ) . '</p>' .
			'</div>' .
			'</div>';
	}

	$days          = $data['days'] ?? array();
	$has_any_slots = false;
	foreach ( $days as $day_data ) {
		if ( ! empty( $day_data['slots'] ) ) {
			$has_any_slots = true;
			break;
		}
	}

	if ( ! $has_any_slots ) {
		return '<div ' . $wrapper_attributes . '>' .
			'<div class="wp-block-group is-empty"><p>' . esc_html__( 'No weekly schedule for this station.', 'radio-player-page' ) . '</p></div>' .
			'</div>';
	}

	$station_page_url = $data['station_page_url'] ?? '';
	$station_page_url = ( is_string( $station_page_url ) && '' !== $station_page_url ) ? $station_page_url : '';

	$html = '<div ' . $wrapper_attributes . '>';

	foreach ( $days as $day_data ) {
		$slots = $day_data['slots'] ?? array();
		if ( empty( $slots ) ) {
			continue;
		}
		$day_key = (string) ( $day_data['day_key'] ?? '' );
		$label   = (string) ( $day_data['label'] ?? $day_key );
		$html   .= '<section class="wp-block-group wp-block-radplapag-schedule__day" data-day="' . esc_attr( $day_key ) . '">';
		$html   .= '<h' . $heading_level . ' class="wp-block-heading">' . esc_html( $label ) . '</h' . $heading_level . '>';
		$html   .= '<ul class="wp-block-list">';

		foreach ( $slots as $slot ) {
			$program_name = (string) ( $slot['program_name'] ?? '' );
			$time_range   = (string) ( $slot['time_range'] ?? '' );
			$is_live      = ! empty( $slot['is_live'] );
			$is_rerun     = ! empty( $slot['is_rerun'] );
			$slot_class   = 'wp-block-list-item wp-block-radplapag-schedule__slot';
			if ( $is_live ) {
				$slot_class .= ' is-live';
			}
			$html .= '<li class="' . esc_attr( $slot_class ) . '"' . ( $is_live ? ' data-is-live="true"' : '' ) . '>';
			$html .= '<p class="wp-block-paragraph wp-block-radplapag-schedule__time">' . esc_html( $time_range ) . '</p>';
			// The time slot, then the name with the «On Air» chip and the link on air (ADR 0111).
			$name = esc_html( '' !== $program_name ? $program_name : '—' );
			if ( $is_live && '' !== $station_page_url ) {
				$name = '<a href="' . esc_url( $station_page_url ) . '" target="_blank" rel="noopener noreferrer">' . $name . '</a>';
			}
			if ( $is_live ) {
				$name = '<span class="wp-block-radplapag-schedule__chip">' . esc_html__( 'On Air', 'radio-player-page' ) . '</span> ' . $name;
			}
			if ( $is_rerun ) {
				$name .= ' <span class="wp-block-radplapag-schedule__rerun">' . esc_html__( '(Rerun)', 'radio-player-page' ) . '</span>';
			}
			$html .= '<p class="wp-block-paragraph wp-block-radplapag-schedule__name">' . $name . '</p>';
			if ( $show_description ) {
				$program_description = (string) ( $slot['program_description'] ?? '' );
				if ( '' !== $program_description ) {
					$html .= '<div class="wp-block-group wp-block-radplapag-schedule__description"><p class="wp-block-paragraph">' . esc_html( $program_description ) . '</p></div>';
				}
			}
			if ( $show_extended_description ) {
				$program_extended_description = (string) ( $slot['program_extended_description'] ?? '' );
				if ( '' !== $program_extended_description ) {
					$html .= '<div class="wp-block-group wp-block-radplapag-schedule__description"><p class="wp-block-paragraph">' . nl2br( esc_html( $program_extended_description ) ) . '</p></div>';
				}
			}
			$html .= '</li>';
		}

		$html .= '</ul>';
		$html .= '</section>';
	}

	$html .= '</div>';

	return $html;
}
