<?php
/**
 * The title and description of the clean page head.
 *
 * @package radio-player-page
 * @since 3.8.0
 */

namespace RadioPlayerPage\Player;

defined( 'ABSPATH' ) || exit;

/**
 * Chooses the title and description that radplapag_output_clean_page() prints in
 * `<title>`, `description` and their Open Graph and Twitter copies (ADR 0086).
 *
 * @since 3.8.0
 */
final class Head_Meta {

	/**
	 * Each SEO field, trimmed, if it is not empty; else its default. The SEO
	 * title does not change the default description.
	 *
	 * @since 3.8.0
	 *
	 * @param string $seo_title           SEO title of the station.
	 * @param string $seo_description     SEO description of the station.
	 * @param string $display_title       Station title, or the site name without one.
	 * @param string $default_description Translated "Listen to <display title> live".
	 * @return array{title: string, description: string}
	 */
	public static function resolve( string $seo_title, string $seo_description, string $display_title, string $default_description ): array {
		$seo_title       = trim( $seo_title );
		$seo_description = trim( $seo_description );

		return array(
			'title'       => '' !== $seo_title ? $seo_title : $display_title,
			'description' => '' !== $seo_description ? $seo_description : $default_description,
		);
	}
}
