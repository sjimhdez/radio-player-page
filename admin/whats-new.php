<?php
/**
 * What's New page under RPP: the news of the last two minor versions (ADR 0115).
 *
 * Only its submenu announces it: no notices, redirects or badges.
 *
 * @package radio-player-page
 * @since 3.9.0
 */

defined( 'ABSPATH' ) || exit;

/**
 * Adds What's New as the third submenu under RPP.
 *
 * Priority 20: after core adds the Stations and Programs submenus (10) and before
 * radplapag_remove_duplicate_rpp_submenu() (99).
 *
 * @since 3.9.0
 *
 * @return void
 */
function radplapag_add_whats_new_page(): void {
	add_submenu_page(
		'radplapag',
		esc_html__( 'What’s New', 'radio-player-page' ),
		esc_html__( 'What’s New', 'radio-player-page' ),
		'manage_options',
		'radplapag-whats-new',
		'radplapag_render_whats_new_page'
	);
}
add_action( 'admin_menu', 'radplapag_add_whats_new_page', 20 );

/**
 * Prints the What's New page.
 *
 * @since 3.9.0
 *
 * @return void
 */
function radplapag_render_whats_new_page(): void {
	?>
	<div class="wrap">
		<h1><?php esc_html_e( 'What’s New', 'radio-player-page' ); ?></h1>
		<p>
			<?php
			/* translators: Radio Player Page is the plugin name. */
			esc_html_e( 'These are the main changes in the last two versions of Radio Player Page.', 'radio-player-page' );
			?>
		</p>
		<?php foreach ( radplapag_get_whats_new() as $radplapag_version => $radplapag_items ) : ?>
			<section>
				<h2>
					<?php
					/* translators: %s: minor version of the plugin, e.g. 3.9. */
					echo esc_html( sprintf( __( 'Version %s', 'radio-player-page' ), $radplapag_version ) );
					?>
				</h2>
				<ul>
					<?php foreach ( $radplapag_items as $radplapag_item ) : ?>
						<li><strong><?php echo esc_html( $radplapag_item['title'] ); ?></strong> <?php echo esc_html( $radplapag_item['text'] ); ?></li>
					<?php endforeach; ?>
				</ul>
			</section>
		<?php endforeach; ?>
		<p>
			<a href="https://wordpress.org/plugins/radio-player-page/#developers" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'See the changelog on WordPress.org', 'radio-player-page' ); ?><span class="screen-reader-text"> <?php esc_html_e( '(opens in a new tab)', 'radio-player-page' ); ?></span></a>
		</p>
	</div>
	<?php
}

/**
 * Returns the news of the last two minor versions, newest first.
 *
 * The content is internal and changes with every minor version: the skill release adds
 * the news of a new minor and drops the oldest one (ADR 0115).
 *
 * @since 3.9.0
 *
 * @return array<string, list<array{title: string, text: string}>> Minor version → news.
 */
function radplapag_get_whats_new(): array {
	return array(
		'3.9' => array(
			array(
				/* translators: Title of a news item, in bold before its text. Keep the final period or use the punctuation of your language. */
				'title' => __( 'Blocks that match your theme.', 'radio-player-page' ),
				/* translators: "RPP" is the prefix of the block names. "Color" is the Color panel of the block editor: use the same translation as WordPress. */
				'text'  => __( 'The four RPP blocks have a new design and take the background and text colors of your theme, also on the pages where you already use them. For other colors, such as a dark player, choose a background and a text color in the Color panel of the block.', 'radio-player-page' ),
			),
			array(
				/* translators: Title of a news item, in bold before its text. Keep the final period or use the punctuation of your language. "On Air" is the label of the blocks. Use the same translation. */
				'title' => __( 'Your own On Air color.', 'radio-player-page' ),
				/* translators: "On Air" is the label of the blocks and of its setting in the Color panel. "Color" is the Color panel of the block editor. Use the same translations. */
				'text'  => __( 'Choose the color of the On Air label in the Color panel of any RPP block. The editor warns you if the label is hard to read. If you do not choose a color, it stays red.', 'radio-player-page' ),
			),
			array(
				/* translators: Title of a news item, in bold before its text. Keep the final period or use the punctuation of your language. */
				'title' => __( 'Hide the player page link.', 'radio-player-page' ),
				/* translators: "RPP: Radio Player" is the block name and "Show player page link" is a setting of that block. Use the same translations. */
				'text'  => __( 'In the RPP: Radio Player block, turn off Show player page link to remove the icon that opens the player page. The block still plays your live stream.', 'radio-player-page' ),
			),
			array(
				/* translators: Title of a news item, in bold before its text. Keep the final period or use the punctuation of your language. "Welcome Audio" is the name of the field on the radio station screen. Use the same translation. */
				'title' => __( 'A new look for the Welcome Audio preview.', 'radio-player-page' ),
				/* translators: "Welcome Audio" is the name of the field on the radio station screen. Use the same translation. */
				'text'  => __( 'On the radio station screen, the Welcome Audio preview now uses the WordPress audio player, so it looks the same in every browser.', 'radio-player-page' ),
			),
		),
		'3.8' => array(
			array(
				/* translators: Title of a news item, in bold before its text. Keep the final period or use the punctuation of your language. "RPP: Radio Player" is the block name. Use the same translation. */
				'title' => __( 'RPP: Radio Player block.', 'radio-player-page' ),
				/* translators: "RPP: Radio Player" is the block name. Use the same translation. */
				'text'  => __( 'Play your live stream in any post or page, in a card with the image and name of your radio station and the radio show on air.', 'radio-player-page' ),
			),
			array(
				/* translators: Title of a news item, in bold before its text. Keep the final period or use the punctuation of your language. */
				'title' => __( 'Link to your website.', 'radio-player-page' ),
				/* translators: "Show link to your website" is a setting on the radio station screen. Use the same translation. */
				'text'  => __( 'On the radio station screen, turn on Show link to your website to add an arrow at the top of the player page. It opens your website in a new tab, so the live stream keeps playing.', 'radio-player-page' ),
			),
			array(
				/* translators: Title of a news item, in bold before its text. Keep the final period or use the punctuation of your language. "SEO" is the name of the box on the radio station screen. Use the same translation. */
				'title' => __( 'SEO box.', 'radio-player-page' ),
				'text'  => __( 'On the radio station screen, give each player page its own title and description for search results and social media previews.', 'radio-player-page' ),
			),
		),
	);
}
