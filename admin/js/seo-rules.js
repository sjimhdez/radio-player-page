/**
 * SEO box rules for the admin: pure functions over data, no DOM.
 * station-admin.js paints the counters and the placeholders they return
 * (ADR 0086). The counter never blocks the save.
 *
 * Exposed as window.radplapagSeoRules (internal, not a public API).
 */
( function () {
	// What search engines show, roughly: they cut by pixels, not characters.
	const LIMITS = { seo_title: 60, seo_description: 155 };

	/**
	 * Characters of a value, by code point (an emoji is one), untrimmed.
	 *
	 * @param {string} value Field value.
	 * @return {number} Count.
	 */
	function count( value ) {
		return [ ...value ].length;
	}

	/**
	 * Text of the counter of a field: one whole string, with the notice past
	 * its limit (never two strings joined, for the translators).
	 *
	 * @param {string} field   `seo_title` or `seo_description`.
	 * @param {string} value   Field value.
	 * @param {Object} strings radplapagAdmin.strings (seoCount, seoCountOver).
	 * @return {{text: string, over: boolean}} Counter.
	 */
	function counter( field, value, strings ) {
		const n = count( value );
		const over = n > LIMITS[ field ];
		const format = over ? strings.seoCountOver : strings.seoCount;
		return { text: format.replace( '%d', String( n ) ), over };
	}

	/**
	 * Placeholders of the two fields: the defaults of the player page.
	 *
	 * @param {string} title             Station title as typed.
	 * @param {string} siteName          Site name, without a title.
	 * @param {string} descriptionFormat Translated "Listen to %s live".
	 * @return {{title: string, description: string}} Placeholders.
	 */
	function placeholders( title, siteName, descriptionFormat ) {
		// The server falls back with empty(), for which '0' is empty too.
		const shown = title === '' || title === '0' ? siteName : title;
		return {
			title: shown,
			description: descriptionFormat.replace( '%s', () => shown ),
		};
	}

	const rules = {
		LIMITS,
		count,
		counter,
		placeholders,
	};

	window.radplapagSeoRules = rules;

	if ( typeof module !== 'undefined' && module.exports ) {
		module.exports = rules;
	}
} )();
