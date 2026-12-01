<?php
/**
 * Fired when the plugin is uninstalled.
 *
 * This file removes all plugin data from the database when the plugin
 * is uninstalled. It only runs when the user explicitly chooses to
 * uninstall the plugin (not just deactivate it).
 *
 * @package radio-player-page
 * @since      3.1.0
 */

// If uninstall not called from WordPress, then exit.
if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

/**
 * Deletes all radplapag_program posts (and their meta) for the current blog.
 *
 * @since 3.3.0
 * @since 3.5.0 Deletes posts in every registered status, trash and auto-draft included.
 *
 * @return void
 */
function radplapag_uninstall_delete_programs(): void {
	$posts = get_posts(
		array(
			'post_type'      => 'radplapag_program',
			'post_status'    => array_keys( get_post_stati() ),
			'posts_per_page' => -1,
			'fields'         => 'ids',
		)
	);
	foreach ( $posts as $post_id ) {
		wp_delete_post( (int) $post_id, true );
	}
}

/**
 * Deletes all radplapag_station posts (and their meta) for the current blog.
 *
 * @since 3.3.0
 * @since 3.5.0 Deletes posts in every registered status, trash and auto-draft included.
 *
 * @return void
 */
function radplapag_uninstall_delete_stations(): void {
	$posts = get_posts(
		array(
			'post_type'      => 'radplapag_station',
			'post_status'    => array_keys( get_post_stati() ),
			'posts_per_page' => -1,
			'fields'         => 'ids',
		)
	);
	foreach ( $posts as $post_id ) {
		wp_delete_post( (int) $post_id, true );
	}
}

/**
 * Deletes the options, transients and internal meta of the plugin for the current blog.
 *
 * Runs before the posts are deleted: the error transients of each station are found
 * by its ID, in any status.
 *
 * @since 3.5.0
 * @since 3.7.0 Deletes the start mark of the new year survey (ADR 0080).
 *
 * @return void
 */
function radplapag_uninstall_delete_site_data(): void {
	$stations = get_posts(
		array(
			'post_type'      => 'radplapag_station',
			'post_status'    => array_keys( get_post_stati() ),
			'posts_per_page' => -1,
			'fields'         => 'ids',
		)
	);
	foreach ( $stations as $station_id ) {
		delete_transient( 'radplapag_station_field_errors_' . (int) $station_id );
		delete_transient( 'radplapag_station_schedule_errors_' . (int) $station_id );
	}

	delete_option( 'radplapag_settings' );
	delete_option( 'radplapag_db_version' );
	delete_option( 'radplapag_migration_skipped_cpt_conflict' );
	delete_option( 'radplapag_migrating' );
	delete_option( 'radplapag_survey_since' );
	delete_transient( 'radplapag_migrating' );
	delete_transient( 'radplapag_migration_success_notice' );
	delete_transient( 'radplapag_migration_error_notice' );
	delete_post_meta_by_key( '_radplapag_migration_pending' );
}

/**
 * Remove plugin data from database.
 *
 * Deletes the options, transients and internal meta of the plugin, all station and
 * program CPT posts (and their meta) and the survey dismissal of every user, and
 * flushes cache.
 * Handles both single site and multisite installations.
 *
 * @package radio-player-page
 * @since 3.1.0
 * @since 3.3.0 Deletes radplapag_program and radplapag_station posts.
 * @since 3.5.0 Deletes the legacy settings, the migration lock and every transient.
 * @since 3.7.0 Deletes the survey dismissal of every user, once: user meta belongs to the
 *              whole network (ADR 0080).
 *
 * @return void
 */
function radplapag_uninstall_plugin(): void {
	radplapag_uninstall_delete_site_data();
	radplapag_uninstall_delete_stations();
	radplapag_uninstall_delete_programs();
	delete_metadata( 'user', 0, 'radplapag_survey_dismissed', '', true );
	wp_cache_flush();

	if ( is_multisite() ) {
		$sites = get_sites( array( 'number' => 0 ) );
		foreach ( $sites as $site ) {
			switch_to_blog( $site->blog_id );
			radplapag_uninstall_delete_site_data();
			radplapag_uninstall_delete_stations();
			radplapag_uninstall_delete_programs();
			restore_current_blog();
		}
	}
}

// Run uninstall function.
radplapag_uninstall_plugin();
