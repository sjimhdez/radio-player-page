<?php
/**
 * Tests for RadioPlayerPage\Player\Head_Meta.
 *
 * @package radio-player-page
 */

namespace RadioPlayerPage\Tests\Unit\Player;

use RadioPlayerPage\Player\Head_Meta;
use Yoast\PHPUnitPolyfills\TestCases\TestCase;

/**
 * The title and description of the clean page head (ADR 0086).
 */
final class HeadMetaTest extends TestCase {

	const DEFAULT_DESCRIPTION = 'Listen to Radio One live';

	/**
	 * Each SEO field replaces only its own default; empty, the default stays.
	 *
	 * @dataProvider data_resolve
	 *
	 * @param string                                   $seo_title       SEO title.
	 * @param string                                   $seo_description SEO description.
	 * @param array{title: string, description: string} $expected        Expected head meta.
	 */
	public function test_resolve( $seo_title, $seo_description, $expected ) {
		$this->assertSame( $expected, Head_Meta::resolve( $seo_title, $seo_description, 'Radio One', self::DEFAULT_DESCRIPTION ) );
	}

	/**
	 * SEO fields and the expected head meta.
	 *
	 * @return array<string, array{0: string, 1: string, 2: array{title: string, description: string}}>
	 */
	public function data_resolve() {
		return array(
			'both empty'          => array(
				'',
				'',
				array(
					'title'       => 'Radio One',
					'description' => self::DEFAULT_DESCRIPTION,
				),
			),
			// The SEO title does not change the default description.
			'only title'          => array(
				'Radio One | Live News',
				'',
				array(
					'title'       => 'Radio One | Live News',
					'description' => self::DEFAULT_DESCRIPTION,
				),
			),
			'only description'    => array(
				'',
				'News & music, all day.',
				array(
					'title'       => 'Radio One',
					'description' => 'News & music, all day.',
				),
			),
			'both'                => array(
				'Rock & Roll "Live"',
				'News & music, all day.',
				array(
					'title'       => 'Rock & Roll "Live"',
					'description' => 'News & music, all day.',
				),
			),
			'only spaces = empty' => array(
				"  \t ",
				'   ',
				array(
					'title'       => 'Radio One',
					'description' => self::DEFAULT_DESCRIPTION,
				),
			),
			'trimmed'             => array(
				'  Radio One | Live  ',
				' News. ',
				array(
					'title'       => 'Radio One | Live',
					'description' => 'News.',
				),
			),
		);
	}
}
