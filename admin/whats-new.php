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
 * Enqueues the layout stylesheet of the What's New page, only on that page.
 *
 * Compares with the hook name core gives the page, which depends on the translated
 * title of the RPP menu, never with a literal.
 *
 * @since 3.10.0
 *
 * @param string $hook_suffix Current admin page.
 * @return void
 */
function radplapag_whats_new_styles( $hook_suffix ): void {
	if ( get_plugin_page_hookname( 'radplapag-whats-new', 'radplapag' ) !== $hook_suffix ) {
		return;
	}

	wp_enqueue_style(
		'radplapag-whats-new',
		plugin_dir_url( __FILE__ ) . 'css/whats-new.css',
		array(),
		'3.10.0'
	);
}
add_action( 'admin_enqueue_scripts', 'radplapag_whats_new_styles' );

/**
 * Adds a What's New link at the end of the plugin's row on the Plugins screen.
 *
 * A row link, like View details, not a notice (ADR 0122). Only for users who can open
 * the page, and not in the network admin: the page belongs to each site.
 *
 * @since 3.10.0
 *
 * @param array<int|string, string> $plugin_meta Links and texts of the row.
 * @param string                    $plugin_file Plugin basename of the row.
 * @return array<int|string, string> The row, with the link on the plugin's own row.
 */
function radplapag_whats_new_plugin_row_meta( $plugin_meta, $plugin_file ): array {
	$plugin_meta = (array) $plugin_meta;
	if ( plugin_basename( RADPLAPAG_PLUGIN_FILE ) !== $plugin_file || ! current_user_can( 'manage_options' ) || is_network_admin() ) {
		return $plugin_meta;
	}

	$plugin_meta[] = sprintf(
		'<a href="%1$s" aria-label="%2$s">%3$s</a>',
		esc_url( admin_url( 'admin.php?page=radplapag-whats-new' ) ),
		/* translators: Heading of the What’s New page and accessible name of its link on the Plugins screen. Start with the same translation of "What’s New". */
		esc_attr__( 'What’s New in Radio Player Page', 'radio-player-page' ),
		esc_html__( 'What’s New', 'radio-player-page' )
	);

	return $plugin_meta;
}
add_filter( 'plugin_row_meta', 'radplapag_whats_new_plugin_row_meta', 10, 2 );

/**
 * Prints the What's New page.
 *
 * @since 3.9.0
 * @since 3.10.0 Cards of core in three columns: the news, with the installed minor version checked, the author note and Coming (ADR 0122).
 *
 * @return void
 */
function radplapag_render_whats_new_page(): void {
	$radplapag_minor     = implode( '.', array_slice( explode( '.', RADPLAPAG_VERSION ), 0, 2 ) );
	$radplapag_note_html = array(
		'a'      => array(
			'href'   => true,
			'target' => true,
			'rel'    => true,
		),
		'strong' => array(),
		'span'   => array( 'class' => true ),
	);
	?>
	<div class="wrap radplapag-whats-new">
		<h1>
			<?php
			/* translators: Heading of the What’s New page and accessible name of its link on the Plugins screen. Start with the same translation of "What’s New". */
			esc_html_e( 'What’s New in Radio Player Page', 'radio-player-page' );
			?>
		</h1>
		<div class="radplapag-whats-new__columns">
			<div class="radplapag-whats-new__news">
				<?php foreach ( radplapag_get_whats_new() as $radplapag_version => $radplapag_items ) : ?>
					<?php $radplapag_installed = (string) $radplapag_version === $radplapag_minor; ?>
					<section class="card">
						<h2<?php echo $radplapag_installed ? ' class="radplapag-whats-new__installed"' : ''; ?>>
							<?php
							/* translators: %s: minor version of the plugin, e.g. 3.9. */
							echo esc_html( sprintf( __( 'Version %s', 'radio-player-page' ), $radplapag_version ) );
							?>
							<?php if ( $radplapag_installed ) : ?>
								<span class="dashicons dashicons-yes-alt" aria-hidden="true"></span><span class="screen-reader-text">
								<?php
								/* translators: Hidden text for screen readers, read after "Version %s": this is the version installed on this site. It refers to the version. */
								esc_html_e( 'Installed', 'radio-player-page' );
								?>
								</span>
							<?php endif; ?>
						</h2>
						<ul class="ul-disc">
							<?php foreach ( $radplapag_items as $radplapag_item ) : ?>
								<li><strong><?php echo esc_html( $radplapag_item['title'] ); ?></strong> <?php echo esc_html( $radplapag_item['text'] ); ?></li>
							<?php endforeach; ?>
						</ul>
					</section>
				<?php endforeach; ?>
			</div>
			<section class="card radplapag-whats-new__note">
				<h2><?php esc_html_e( 'A Note from the Author', 'radio-player-page' ); ?></h2>
				<?php foreach ( radplapag_get_author_note() as $radplapag_paragraph ) : ?>
					<p><?php echo wp_kses( $radplapag_paragraph, $radplapag_note_html ); ?></p>
				<?php endforeach; ?>
				<p class="radplapag-whats-new__signature">
					<a href="https://profiles.wordpress.org/sjimhdez/" target="_blank" rel="noopener noreferrer"><bdi>Santiago Jiménez H.</bdi><span class="screen-reader-text"> <?php esc_html_e( '(opens in a new tab)', 'radio-player-page' ); ?></span></a>
					<span class="description"><bdi>(@sjimhdez)</bdi></span><br>
					<span class="description">
						<?php
						/* translators: Radio Player Page is the plugin name. */
						esc_html_e( 'Author of Radio Player Page', 'radio-player-page' );
						?>
					</span>
				</p>
			</section>
			<?php radplapag_render_whats_new_coming( radplapag_get_whats_coming() ); ?>
		</div>
	</div>
	<?php
}

/**
 * Prints the Coming card of the What's New page, or nothing with no items.
 *
 * @since 3.10.0
 *
 * @param array<int, string> $items Items, as radplapag_get_whats_coming() returns them.
 * @return void
 */
function radplapag_render_whats_new_coming( array $items ): void {
	if ( ! $items ) {
		return;
	}
	?>
	<section class="card radplapag-whats-new__coming">
		<h2><?php esc_html_e( 'Coming', 'radio-player-page' ); ?></h2>
		<ul class="ul-disc">
			<?php foreach ( $items as $radplapag_item ) : ?>
				<li><?php echo esc_html( $radplapag_item ); ?></li>
			<?php endforeach; ?>
		</ul>
	</section>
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
		'3.10' => array(
			array(
				/* translators: Title of a news item, in bold before its text. Keep the final period or use the punctuation of your language. */
				'title' => __( 'Choose the static animation.', 'radio-player-page' ),
				/* translators: "Static Animation", "Dots", "Sweep" and "Scanner" are the field and the options of the radio station screen: use the same translations. */
				'text'  => __( 'On the radio station screen, choose the Static Animation of the player page: Dots, Sweep or Scanner. Listeners see it when the player has no visualizer, such as on iPhone and iPad.', 'radio-player-page' ),
			),
			array(
				/* translators: Title of a news item, in bold before its text. Keep the final period or use the punctuation of your language. */
				'title' => __( 'Your static animation color.', 'radio-player-page' ),
				/* translators: "Static Animation Color" is a field of the radio station screen: use the same translation. */
				'text'  => __( 'Choose one of eight colors in Static Animation Color. If you do not choose one, it stays red, a slightly brighter red than before.', 'radio-player-page' ),
			),
			array(
				/* translators: Title of a news item, in bold before its text. Keep the final period or use the punctuation of your language. */
				'title' => __( 'Every theme color in your blocks.', 'radio-player-page' ),
				/* translators: "RPP" is the prefix of the block names. "Color" is the Color panel of the block editor: use the same translation as WordPress. */
				'text'  => __( 'The RPP blocks now apply any color you choose in the Color panel, including theme colors with transparency.', 'radio-player-page' ),
			),
		),
		'3.9'  => array(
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
	);
}

/**
 * Returns what is coming next, with no dates or versions: plans may change.
 *
 * The content is internal: the skill release rewrites it with every minor version, or
 * leaves it empty (ADR 0122). It never announces the streaming provider service.
 *
 * @since 3.10.0
 *
 * @return list<string> 0 to 5 titles, with no text after them.
 */
function radplapag_get_whats_coming(): array {
	return array(
		/* translators: Item of what is coming, a title with no text after it: the people of each radio show (hosts, DJs, producers). "Radio show" is the term used across the plugin. Use the same translation. */
		__( 'Radio show team', 'radio-player-page' ),
		/* translators: Item of what is coming, a title with no text after it. "Logo Image" is a field of the radio station screen: use the same translation. "Player page" is the page of each radio station that plays its live stream. */
		__( 'Logo Image sizes on the player page', 'radio-player-page' ),
	);
}

/**
 * Returns the author's note: a short letter to the plugin's users.
 *
 * Fixed: the author changes it in a release only if they want to (ADR 0122). Each
 * paragraph may carry strong, links to admin screens and a link to the survey that
 * opens in a new tab and says so to screen readers; the page filters it with wp_kses().
 *
 * @since 3.10.0
 *
 * @return list<string> 1 to 4 paragraphs, with markup.
 */
function radplapag_get_author_note(): array {
	return array(
		/* translators: Greeting at the start of a letter from the plugin author to its users. */
		__( 'Dear community,', 'radio-player-page' ),
		/* translators: Part of a letter from the plugin author. "Player page" is the page of each radio station that plays its live stream. */
		__( 'As 2026 comes to an end, I am satisfied to have reached the goal I set: to make the player page stronger with four blocks that let you bring all of your radio station’s content into the rest of your website, showing the weekly schedule, the radio shows, or a player right on your pages as an alternative to the dedicated player page.', 'radio-player-page' ),
		sprintf(
			/* translators: Part of a letter from the plugin author. 1: URL of the community survey, an external form. 2: "(opens in a new tab)", hidden text for screen readers. Keep the HTML tags. */
			__( 'Looking ahead to 2027, I am already collecting the suggestions you send through the survey, and some of those ideas are already on the 2027 roadmap. If you have not answered it yet, I encourage you to <a href="%1$s" rel="noopener noreferrer" target="_blank">take the community survey<span class="screen-reader-text"> %2$s</span></a>.', 'radio-player-page' ),
			esc_url( \RadioPlayerPage\Survey\Survey_Window::URL ),
			esc_html__( '(opens in a new tab)', 'radio-player-page' )
		),
		/* translators: Closing line of a letter from the plugin author. */
		__( 'Thank you all for trusting Radio Player Page.', 'radio-player-page' ),
	);
}
