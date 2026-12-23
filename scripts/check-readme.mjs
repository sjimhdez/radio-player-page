#!/usr/bin/env node
/**
 * Guard of the readme.txt (spec 0032, ADR 0083): checks the rules of
 * .claude/skills/edit-readme/rules.md whose "Comprobación" says "guarda".
 * Rules that need the real parser of wordpress.org stay with Plugin Check;
 * the rest, with the review of the edit-readme skill.
 *
 * The readme is read the way the directory parser reads it (phase 0, R1): the
 * name line, the headers, the short description, the `== Section ==` (or
 * `## Section`) sections, the `= Subheading =` lines inside them, lists and
 * fenced code blocks. Inline code and code blocks do not count as prose.
 *
 * Each violation has an `id` (`RM-NN`, or `RM-NN:<subject>` when a rule can be
 * broken more than once), stable when lines move, for the baseline of
 * tests/js/readme.test.js. Its severity is `error`, `warning` or
 * `recommendation`: recommendations (the size, RM-44, and a word repeated
 * 31–49 times, RM-48) are printed but never enter the baseline (ADR 0117).
 *
 * Usage: node scripts/check-readme.mjs [plugin-dir] [--json]
 * Exits with 1 when there is an error.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAIN_FILE = 'radio-player-page.php';

// Severity and source (key of the catalog's source table) of each rule.
const RULES = {
	'RM-01': { severity: 'error', source: 'V' },
	'RM-02': { severity: 'warning', source: 'PC' },
	'RM-04': { severity: 'warning', source: 'P' },
	'RM-05': { severity: 'error', source: 'HR' },
	'RM-06': { severity: 'error', source: 'HR' },
	'RM-08': { severity: 'error', source: 'PC' },
	'RM-09': { severity: 'error', source: 'FAQ' },
	'RM-11': { severity: 'error', source: 'HR' },
	'RM-13': { severity: 'error', source: 'HR' },
	'RM-14': { severity: 'error', source: 'PC' },
	'RM-15': { severity: 'error', source: 'HR' },
	'RM-16': { severity: 'error', source: 'HR' },
	'RM-17': { severity: 'error', source: 'EX' },
	'RM-18': { severity: 'warning', source: 'V' },
	'RM-19': { severity: 'error', source: 'PC' },
	'RM-20': { severity: 'warning', source: 'HR' },
	'RM-21': { severity: 'error', source: 'P' },
	'RM-25': { severity: 'error', source: 'EX' },
	'RM-26': { severity: 'warning', source: 'HR' },
	'RM-28': { severity: 'error', source: 'PA' },
	'RM-30': { severity: 'warning', source: 'PRJ' },
	'RM-31': { severity: 'warning', source: 'EX' },
	'RM-32': { severity: 'warning', source: 'PRJ' },
	'RM-33': { severity: 'warning', source: 'HR' },
	'RM-36': { severity: 'warning', source: 'PC' },
	'RM-37': { severity: 'warning', source: 'PRJ' },
	'RM-38': { severity: 'warning', source: 'EX' },
	'RM-39': { severity: 'warning', source: 'P' },
	'RM-40': { severity: 'warning', source: 'P' },
	'RM-41': { severity: 'warning', source: 'EX' },
	'RM-43': { severity: 'warning', source: 'P' },
	'RM-44': { severity: 'recommendation', source: 'HR' },
	'RM-47': { severity: 'error', source: 'G4' },
	'RM-48': { severity: 'recommendation', source: 'KS' },
	'RM-61': { severity: 'warning', source: 'SG' },
	'RM-64': { severity: 'warning', source: 'SG' },
	'RM-69': { severity: 'error', source: 'PRJ' },
	'RM-72': { severity: 'error', source: 'FAQ' },
	'RM-73': { severity: 'warning', source: 'FAQ' },
	'RM-74': { severity: 'warning', source: 'V' },
	'RM-76': { severity: 'warning', source: 'SG' },
};

// wordpress.org recommends 10k; the project allows 12k (ADR 0116).
const SIZE_LIMIT = 12288;

// Headers the directory parser reads (P 126–138), lower case.
const VALID_HEADERS = [
	'contributors',
	'donate link',
	'tags',
	'requires at least',
	'requires',
	'tested up to',
	'tested',
	'stable tag',
	'requires php',
	'license',
	'license uri',
];

const SHORT_DESCRIPTION_LIMIT = 150;
const DEFAULT_SHORT_DESCRIPTION = 'Here is a short description of the plugin.';

// Sections the directory parser knows (P 102–122), by key.
const KNOWN_SECTIONS = [
	'description',
	'installation',
	'faq',
	'screenshots',
	'changelog',
	'upgrade_notice',
	'other_notes',
];
// Sections the validator notes when missing (V faq_missing…).
const EXPECTED_SECTIONS = {
	faq: 'Frequently Asked Questions',
	changelog: 'Changelog',
	screenshots: 'Screenshots',
};
// Words per section (P 157–162); unknown sections count for Description.
const WORD_LIMITS = { faq: 5000, changelog: 5000 };
const DEFAULT_WORD_LIMIT = 2500;

const UPGRADE_NOTICE_LIMIT = 300;
const MARKUP = /\*\*|__|`|\[[^\]]*\]\(|<\/?[a-z]/i;
const VIDEO_LINE =
	/^\s*https?:\/\/(www\.)?(youtube\.com|youtu\.be|vimeo\.com)\/\S+\s*$/i;

// HTML the directory keeps (P 669–715).
const ALLOWED_HTML = [
	'a',
	'blockquote',
	'br',
	'p',
	'code',
	'pre',
	'em',
	'strong',
	'ul',
	'ol',
	'dl',
	'dt',
	'dd',
	'li',
	'h3',
	'h4',
];
const SOURCE_LINK = /\]\(https:\/\/github\.com\/[^)\s]+\)/;
const FORUM_LINK = /\]\(https:\/\/wordpress\.org\/support\/plugin\/[^)\s]+\)/;
// Keyword stuffing (KS): more than 30 times is likely spam; 50 or more, a
// warning from the team. Function words of English do not count.
const REPEAT_WARNING = 30;
const REPEAT_ERROR = 50;
const FUNCTION_WORDS = new Set(
	(
		'a about after all also an and any are as at be because been before ' +
		'being both but by can could did do does doesn don each either for ' +
		'from had has have how i if in into is isn it its just may might more ' +
		'most much must no nor not of off on once one only or other our out ' +
		'over own same shall should so some such than that the their them ' +
		'then there these they this those through to too under until up us ' +
		'very was we were what when where whether which while who whom why ' +
		'will with within without would you your'
	).split( ' ' )
);

const MAX_TAGS = 5;
const IGNORED_TAGS = [ 'plugin', 'wordpress' ];
const EXAMPLE_DOMAINS =
	/(^|\.)(example\.(com|net|org)|yourdomain\.com|yourwebsite\.com)$/i;

/**
 * Builds a violation of a rule of the catalog.
 *
 * @param {string}      rule     Rule id, e.g. `RM-44`.
 * @param {number}      line     Line of the readme (1-based; 0 for the file).
 * @param {string}      message  What is wrong.
 * @param {string|null} subject  What makes the id unique, if the rule can be
 *                               broken more than once.
 * @param {string|null} severity Severity, when it is not the rule's.
 * @return {Object} Violation.
 */
function violation( rule, line, message, subject = null, severity = null ) {
	return {
		id: subject === null ? rule : `${ rule }:${ subject }`,
		rule,
		severity: severity ?? RULES[ rule ].severity,
		line,
		message,
		source: RULES[ rule ].source,
	};
}

/**
 * Splits the readme into the parts the directory parser reads.
 *
 * @param {string} text Readme without BOM.
 * @return {Object} `{ lines, name, headers, shortDescription, sections }`.
 *                  Every line is `{ text, number, code }`.
 */
export function parseReadme( text ) {
	let inFence = false;
	const lines = text.split( /\r?\n/ ).map( ( raw, index ) => {
		const fence = /^\s*```/.test( raw );
		const code = inFence || fence;
		if ( fence ) {
			inFence = ! inFence;
		}
		return { text: raw, number: index + 1, code };
	} );

	let i = 0;
	while ( i < lines.length && lines[ i ].text.trim() === '' ) {
		i++;
	}
	const name = lines[ i ] ? { ...lines[ i ] } : null;
	if ( name ) {
		name.value = name.text.replace( /^[=#\s]+|[=#\s]+$/g, '' );
		i++;
	}

	const headers = [];
	for ( ; i < lines.length; i++ ) {
		const match = lines[ i ].text.match(
			/^([A-Za-z][A-Za-z ]*?)\s*:\s*(.*)$/
		);
		if ( match && ! /^https?$/i.test( match[ 1 ] ) ) {
			headers.push( {
				key: match[ 1 ].toLowerCase(),
				name: match[ 1 ],
				value: match[ 2 ].trim(),
				number: lines[ i ].number,
			} );
		} else if (
			lines[ i ].text.trim() !== '' ||
			! /^[A-Za-z][A-Za-z ]*:/.test( lines[ i + 1 ]?.text ?? '' )
		) {
			break;
		}
	}

	const shortDescription = [];
	for ( ; i < lines.length && ! sectionTitle( lines[ i ] ); i++ ) {
		if ( lines[ i ].text.trim() !== '' ) {
			shortDescription.push( lines[ i ] );
		}
	}

	const sections = [];
	for ( ; i < lines.length; i++ ) {
		const title = sectionTitle( lines[ i ] );
		if ( title !== null ) {
			sections.push( {
				title,
				key: sectionKey( title ),
				number: lines[ i ].number,
				body: [],
			} );
		} else {
			sections[ sections.length - 1 ].body.push( lines[ i ] );
		}
	}

	return { lines, name, headers, shortDescription, sections };
}

/**
 * Title of a `== Section ==` or `## Section` line (not `###`).
 *
 * @param {Object} line Line.
 * @return {string|null} Title, or null if the line opens no section.
 */
function sectionTitle( line ) {
	if ( line.code ) {
		return null;
	}
	const match =
		line.text.match( /^==\s*(.+?)\s*==\s*$/ ) ||
		line.text.match( /^##\s+(?!#)(.+?)\s*#*\s*$/ );
	return match ? match[ 1 ] : null;
}

/**
 * Key of a section as the parser names it (aliases included), e.g.
 * "Frequently Asked Questions" → `faq`.
 *
 * @param {string} title Section title.
 * @return {string} Key.
 */
function sectionKey( title ) {
	const key = title.toLowerCase().replace( /\s+/g, '_' );
	const aliases = {
		frequently_asked_questions: 'faq',
		screenshot: 'screenshots',
		change_log: 'changelog',
	};
	return aliases[ key ] ?? key;
}

/**
 * Value of a header of the main plugin file (`* Version: 1.0.0`).
 *
 * @param {string} source Main plugin file.
 * @param {string} name   Header name.
 * @return {string|null} Value, or null if the file does not have it.
 */
function pluginHeaderValue( source, name ) {
	const match = source.match(
		new RegExp( `^[ \\t/*#@]*${ name }:\\s*(.+?)\\s*$`, 'mi' )
	);
	return match ? match[ 1 ] : null;
}

/**
 * Rules of the name line and the headers (RM-01–RM-14, RM-73).
 *
 * @param {Object}                                                                  readme       Parsed readme.
 * @param {string}                                                                  pluginHeader Main plugin file, or '' to skip comparisons.
 * @param {(rule: string, line: number, message: string, subject?: string) => void} report       Receives each violation.
 */
function checkHeader( readme, pluginHeader, report ) {
	const { name, headers } = readme;
	const nameLine = name?.number ?? 1;
	const isHeader =
		name &&
		VALID_HEADERS.includes( name.value.split( ':' )[ 0 ].toLowerCase() );
	if (
		! name ||
		! /^=+\s*\S.*?\s*=+$/.test( name.text.trim() ) ||
		name.value === '' ||
		/^plugin name$/i.test( name.value ) ||
		isHeader
	) {
		report(
			'RM-01',
			nameLine,
			'Start the readme with the plugin name: === Plugin Name ===.'
		);
	} else {
		const pluginName = pluginHeaderValue( pluginHeader, 'Plugin Name' );
		if ( pluginName !== null && pluginName !== name.value ) {
			report(
				'RM-02',
				nameLine,
				`The readme name "${ name.value }" differs from the Plugin Name "${ pluginName }" of the main file.`
			);
		}
		if ( /\b(wordpress|plugin)\b/i.test( name.value ) ) {
			report(
				'RM-73',
				nameLine,
				'Leave "WordPress" and "Plugin" out of the plugin name.'
			);
		}
	}

	const byKey = {};
	headers.forEach( ( header, index ) => {
		if ( ! VALID_HEADERS.includes( header.key ) ) {
			report(
				'RM-04',
				header.number,
				`The directory ignores the "${ header.name }" header.`,
				header.key
			);
		} else {
			byKey[ header.key ] = header;
		}
		const previous = headers[ index - 1 ];
		if ( previous && header.number !== previous.number + 1 ) {
			report(
				'RM-04',
				header.number,
				'Remove the blank line between headers.',
				`blank:${ header.key }`
			);
		}
	} );
	const headerLine = headers[ 0 ]?.number ?? nameLine;

	const contributors = byKey.contributors;
	if ( ! contributors ) {
		report(
			'RM-05',
			headerLine,
			'Add the Contributors header with the wordpress.org usernames.',
			'missing'
		);
	} else {
		for ( const login of contributors.value.split( ',' ) ) {
			if ( ! /^[a-z0-9_.@-]+$/i.test( login.trim() ) ) {
				report(
					'RM-05',
					contributors.number,
					`"${ login.trim() }" is not a wordpress.org username.`,
					login.trim(),
					// The catalog: an error if missing, a warning for the format.
					'warning'
				);
			}
		}
	}

	const tagsHeader = byKey.tags;
	const tags = ( tagsHeader?.value ?? '' )
		.split( ',' )
		.map( ( tag ) => tag.trim() )
		.filter( Boolean );
	const tagsLine = tagsHeader?.number ?? headerLine;
	if ( tags.length === 0 ) {
		report( 'RM-06', tagsLine, 'Add one to five tags.', 'none' );
	}
	if ( tags.length > MAX_TAGS ) {
		report(
			'RM-06',
			tagsLine,
			`Use at most ${ MAX_TAGS } tags; the directory ignores the rest.`,
			'too-many'
		);
	}
	for ( const tag of tags ) {
		if ( IGNORED_TAGS.includes( tag.toLowerCase() ) ) {
			report(
				'RM-06',
				tagsLine,
				`The directory ignores the "${ tag }" tag.`,
				tag.toLowerCase()
			);
		}
	}

	for ( const [ key, pluginKey ] of [
		[ 'requires at least', 'Requires at least' ],
		[ 'requires php', 'Requires PHP' ],
	] ) {
		const header = byKey[ key ] ?? byKey[ key.replace( ' at least', '' ) ];
		if ( ! header ) {
			continue;
		}
		if ( ! /^\d+\.\d+$/.test( header.value ) ) {
			report(
				'RM-08',
				header.number,
				`Write ${ pluginKey } as x.y, numbers only.`,
				`${ key }:format`
			);
		}
		const expected = pluginHeaderValue( pluginHeader, pluginKey );
		if ( expected !== null && expected !== header.value ) {
			report(
				'RM-08',
				header.number,
				`${ pluginKey } is ${ header.value } here and ${ expected } in the main file.`,
				`${ key }:mismatch`
			);
		}
	}

	const tested = byKey[ 'tested up to' ] ?? byKey.tested;
	if ( ! tested ) {
		report(
			'RM-09',
			headerLine,
			'Add the Tested up to header.',
			'missing'
		);
	} else if ( ! /^\d+\.\d+$/.test( tested.value ) ) {
		report(
			'RM-09',
			tested.number,
			'Write Tested up to as the major version only (x.y).',
			'format'
		);
	}

	const stable = byKey[ 'stable tag' ];
	const version = pluginHeaderValue( pluginHeader, 'Version' );
	if ( ! stable ) {
		report( 'RM-11', headerLine, 'Add the Stable tag header.', 'missing' );
	} else if ( ! /^[0-9]+(\.[0-9]+)*$/.test( stable.value ) ) {
		report(
			'RM-11',
			stable.number,
			'Use only numbers and periods in the Stable tag, never trunk.',
			'format'
		);
	} else if ( version !== null && version !== stable.value ) {
		report(
			'RM-11',
			stable.number,
			`Stable tag ${ stable.value } differs from Version ${ version } of the main file.`,
			'mismatch'
		);
	}

	const license = byKey.license;
	const pluginLicense = pluginHeaderValue( pluginHeader, 'License' );
	if ( ! license ) {
		report( 'RM-13', headerLine, 'Add the License header.', 'missing' );
	} else if ( pluginLicense !== null && pluginLicense !== license.value ) {
		report(
			'RM-13',
			license.number,
			`License "${ license.value }" differs from "${ pluginLicense }" in the main file.`,
			'mismatch'
		);
	}

	const donate = byKey[ 'donate link' ];
	if ( donate ) {
		let url = null;
		try {
			url = new URL( donate.value );
		} catch {}
		if ( ! url || ! /^https?:$/.test( url.protocol ) ) {
			report(
				'RM-14',
				donate.number,
				'Donate link must be a valid URL.',
				'invalid'
			);
		} else if ( EXAMPLE_DOMAINS.test( url.hostname ) ) {
			report(
				'RM-14',
				donate.number,
				'Donate link points to an example domain.',
				'domain'
			);
		}
	}
}

/**
 * Rules of the short description (RM-15–RM-19).
 *
 * @param {Object}                                                                  readme Parsed readme.
 * @param {(rule: string, line: number, message: string, subject?: string) => void} report Receives each violation.
 */
function checkShortDescription( readme, report ) {
	const lines = readme.shortDescription;
	if ( lines.length === 0 ) {
		report(
			'RM-18',
			readme.sections[ 0 ]?.number ?? 1,
			'Add a short description: one line after the headers.'
		);
		return;
	}
	const first = lines[ 0 ].number;
	if ( lines.length > 1 ) {
		report(
			'RM-15',
			first,
			'Keep the short description on a single line; the directory joins every line before the first section.'
		);
	}
	const text = lines.map( ( line ) => line.text.trim() ).join( ' ' );
	if ( [ ...text ].length > SHORT_DESCRIPTION_LIMIT ) {
		report(
			'RM-16',
			first,
			`The short description has ${ [ ...text ].length } characters; the limit is ${ SHORT_DESCRIPTION_LIMIT }.`
		);
	}
	if ( MARKUP.test( text ) ) {
		report(
			'RM-17',
			first,
			'Remove the markup from the short description.'
		);
	}
	if ( text.startsWith( DEFAULT_SHORT_DESCRIPTION ) ) {
		report(
			'RM-19',
			first,
			'Replace the default text of the sample readme.',
			'short-description'
		);
	}
	const tags = readme.headers.find( ( header ) => header.key === 'tags' );
	if ( tags && /(^|,)\s*tag1\s*(,|$)/i.test( tags.value ) ) {
		report(
			'RM-19',
			tags.number,
			'Replace the default tag1 of the sample readme.',
			'tag1'
		);
	}
}

/**
 * Rules of the sections (RM-20, RM-21, RM-74).
 *
 * @param {Object}                                                                  readme Parsed readme.
 * @param {(rule: string, line: number, message: string, subject?: string) => void} report Receives each violation.
 */
function checkSections( readme, report ) {
	const words = {};
	for ( const section of readme.sections ) {
		const known = KNOWN_SECTIONS.includes( section.key );
		if ( ! known ) {
			report(
				'RM-20',
				section.number,
				`"${ section.title }" is not a section of the directory: it ends up at the end of Description.`,
				section.key
			);
		}
		const key = known ? section.key : 'description';
		words[ key ] ??= { count: 0, number: section.number };
		words[ key ].count += section.body
			.map(
				( line ) => line.text.split( /\s+/ ).filter( Boolean ).length
			)
			.reduce( ( sum, count ) => sum + count, 0 );
	}
	for ( const [ key, { count, number } ] of Object.entries( words ) ) {
		const limit = WORD_LIMITS[ key ] ?? DEFAULT_WORD_LIMIT;
		if ( count > limit ) {
			report(
				'RM-21',
				number,
				`The ${ key } section has ${ count } words; the directory cuts it at ${ limit }.`,
				key
			);
		}
	}
	for ( const [ key, title ] of Object.entries( EXPECTED_SECTIONS ) ) {
		if ( ! readme.sections.some( ( section ) => section.key === key ) ) {
			report( 'RM-74', 1, `Add the ${ title } section.`, key );
		}
	}
}

/**
 * Splits the body of a section by its `= Subheading =` lines.
 *
 * @param {Object[]} body Lines of the section.
 * @return {Object} `{ intro, blocks }`: the lines before the first subheading
 *                  and `{ title, number, lines }` for each subheading.
 */
function subsections( body ) {
	const intro = [];
	const blocks = [];
	for ( const line of body ) {
		const match = ! line.code && line.text.match( /^\s*=\s*(.+?)\s*=\s*$/ );
		if ( match ) {
			blocks.push( {
				title: match[ 1 ],
				number: line.number,
				lines: [],
			} );
		} else {
			( blocks.length ? blocks[ blocks.length - 1 ].lines : intro ).push(
				line
			);
		}
	}
	return { intro, blocks };
}

/**
 * Non-blank lines outside code blocks.
 *
 * @param {Object[]} lines Lines.
 * @return {Object[]} Lines with text.
 */
function textLines( lines ) {
	return lines.filter( ( line ) => ! line.code && line.text.trim() !== '' );
}

/**
 * Version numbers as arrays, for ordering (`2.10.0` > `2.9.1`).
 *
 * @param {string} a Version.
 * @param {string} b Version.
 * @return {number} Negative if a is older than b.
 */
function compareVersions( a, b ) {
	const pa = a.split( '.' ).map( Number );
	const pb = b.split( '.' ).map( Number );
	for ( let i = 0; i < Math.max( pa.length, pb.length ); i++ ) {
		const diff = ( pa[ i ] ?? 0 ) - ( pb[ i ] ?? 0 );
		if ( diff !== 0 ) {
			return diff;
		}
	}
	return 0;
}

/**
 * Bytes of a text once escaped as Plugin Check measures the Upgrade Notice
 * (`strlen` of `esc_html`: `&` counts 5, `'` and `"` 6).
 *
 * @param {string} text Text.
 * @return {number} Bytes.
 */
function escapedBytes( text ) {
	const escaped = text
		.replace( /&/g, '&amp;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' )
		.replace( /"/g, '&quot;' )
		.replace( /'/g, '&#039;' );
	return Buffer.byteLength( escaped, 'utf8' );
}

/**
 * Rules of the FAQ, the screenshots, the changelog and the Upgrade Notice
 * (RM-25–RM-37).
 *
 * @param {Object}                                                                  readme Parsed readme.
 * @param {(rule: string, line: number, message: string, subject?: string) => void} report Receives each violation.
 */
function checkListedSections( readme, report ) {
	const section = ( key ) =>
		readme.sections.find( ( candidate ) => candidate.key === key );
	const stable = readme.headers.find(
		( header ) => header.key === 'stable tag'
	)?.value;

	const faq = section( 'faq' );
	if ( faq ) {
		const { intro, blocks } = subsections( faq.body );
		const bold = textLines( intro ).some( ( line ) =>
			/^\*\*[^*]+\*\*$/.test( line.text.trim() )
		);
		if ( blocks.length === 0 && ! bold ) {
			report(
				'RM-25',
				faq.number,
				'Write each question as = Question? =.',
				'none'
			);
		} else if ( blocks.length > 0 && textLines( intro ).length > 0 ) {
			report(
				'RM-25',
				textLines( intro )[ 0 ].number,
				'Move this text under a question: the FAQ is only questions and answers.',
				'intro'
			);
		}
		for ( const line of textLines( faq.body ) ) {
			if ( /^\s*[QA]\s*:/.test( line.text ) ) {
				report(
					'RM-25',
					line.number,
					'Q:/A: is not a FAQ format; write the question as = Question? =.',
					'qa'
				);
				break;
			}
		}
		const last = textLines( faq.body ).pop();
		if ( last && VIDEO_LINE.test( last.text ) ) {
			report( 'RM-26', last.number, 'Do not end the FAQ with a video.' );
		}
	}

	const screenshots = section( 'screenshots' );
	if ( screenshots ) {
		let expected = 1;
		for ( const line of textLines( screenshots.body ) ) {
			const match = line.text.match( /^(\d+)\.\s+(.*)$/ );
			if ( ! match ) {
				report(
					'RM-28',
					line.number,
					'Screenshots is a numbered list (1. Caption.), one item per screenshot.',
					`line:${ expected }`
				);
				continue;
			}
			if ( Number( match[ 1 ] ) !== expected ) {
				report(
					'RM-28',
					line.number,
					`Caption ${ match[ 1 ] } is screenshot ${ expected }: the directory numbers by position.`,
					`number:${ expected }`
				);
			}
			if ( MARKUP.test( match[ 2 ] ) ) {
				report(
					'RM-30',
					line.number,
					'Remove the markup from the caption.',
					String( expected )
				);
			}
			expected++;
		}
	}

	const changelog = section( 'changelog' );
	if ( changelog ) {
		const { blocks } = subsections( changelog.body );
		const versions = [];
		for ( const block of blocks ) {
			if ( ! /^\d+(\.\d+)+$/.test( block.title ) ) {
				report(
					'RM-31',
					block.number,
					`Write the version as = x.y.z =, not "${ block.title }".`,
					`format:${ block.title }`
				);
				continue;
			}
			const previous = versions[ versions.length - 1 ];
			if ( previous && compareVersions( block.title, previous ) >= 0 ) {
				report(
					'RM-31',
					block.number,
					`List versions from the newest to the oldest: ${ block.title } comes after ${ previous }.`,
					`order:${ block.title }`
				);
			}
			versions.push( block.title );
			const entry = textLines( block.lines ).find(
				( line ) => ! /^\s*\*\s/.test( line.text )
			);
			if ( entry ) {
				report(
					'RM-31',
					entry.number,
					'Start each changelog entry with "* ".',
					`bullet:${ block.title }`
				);
			}
		}
		if ( stable && versions[ 0 ] !== stable ) {
			report(
				'RM-32',
				changelog.number,
				`The changelog starts with the Stable tag (${ stable }).`
			);
		}
		const majors = new Set(
			versions.map( ( version ) =>
				version.split( '.' ).slice( 0, 2 ).join( '.' )
			)
		);
		if ( majors.size > 2 ) {
			report(
				'RM-33',
				changelog.number,
				`The changelog has ${ majors.size } major versions; keep the current one and at most the previous one, and remove the rest from the readme.`
			);
		}
	}

	const notice = section( 'upgrade_notice' );
	const { blocks: notices } = subsections( notice?.body ?? [] );
	for ( const block of notices ) {
		const text = textLines( block.lines )
			.map( ( line ) => line.text.trim() )
			.join( ' ' );
		const bytes = escapedBytes( text );
		if ( bytes > UPGRADE_NOTICE_LIMIT ) {
			report(
				'RM-36',
				block.number,
				`The Upgrade Notice of ${ block.title } is ${ bytes } bytes once escaped; the limit is ${ UPGRADE_NOTICE_LIMIT }.`,
				block.title
			);
		}
		if ( MARKUP.test( text ) ) {
			report(
				'RM-36',
				block.number,
				`Remove the markup from the Upgrade Notice of ${ block.title }.`,
				`${ block.title }:markup`
			);
		}
	}
	if ( stable && ! notices.some( ( block ) => block.title === stable ) ) {
		report(
			'RM-37',
			notice?.number ?? 1,
			`Add the Upgrade Notice of the Stable tag (${ stable }).`
		);
	}
}

/**
 * Prose of a line: without inline code, link targets or bare URLs of
 * Markdown links.
 *
 * @param {string} text Line.
 * @return {string} Prose.
 */
function prose( text ) {
	return text.replace( /`[^`]*`/g, ' ' ).replace( /\]\([^)]*\)/g, '] ' );
}

/**
 * Whether a line is a list item (`*`, `-`, `+` or `1.`), at any depth.
 *
 * @param {string} text Line.
 * @return {boolean} True for a list item.
 */
function isItem( text ) {
	return /^\s*([*+-]|\d+\.)\s+/.test( text );
}

/**
 * Rules of the format, the content, the style and the project (RM-38–RM-41,
 * RM-47, RM-48, RM-61, RM-64, RM-69, RM-76).
 *
 * @param {Object}                                                                                     readme Parsed readme.
 * @param {(rule: string, line: number, message: string, subject?: string, severity?: string) => void} report Receives each violation.
 */
function checkProse( readme, report ) {
	const counts = {};
	const count = ( text ) => {
		for ( const word of prose( text )
			.replace( /https?:\/\/\S+/g, ' ' )
			.toLowerCase()
			.match( /[a-z]+/g ) ?? [] ) {
			if ( word.length > 1 && ! FUNCTION_WORDS.has( word ) ) {
				counts[ word ] ??= 0;
				counts[ word ]++;
			}
		}
	};
	if ( readme.name ) {
		count( readme.name.value );
	}
	readme.shortDescription.forEach( ( line ) => count( line.text ) );

	let source = false;
	let forum = false;
	for ( const section of readme.sections ) {
		count( section.title );
		const body = section.body;
		const listed = [ 'screenshots', 'changelog' ].includes( section.key );
		let list = null;
		body.forEach( ( line, index ) => {
			if ( line.code ) {
				return;
			}
			const text = line.text;
			const trimmed = text.trim();
			source ||= SOURCE_LINK.test( text );
			forum ||= FORUM_LINK.test( text );

			// Lists: count the top-level items of each one (RM-64).
			if ( isItem( text ) && ! /^\s/.test( text ) ) {
				list ??= { number: line.number, items: 0 };
				list.items++;
			} else if ( trimmed !== '' && ! /^\s/.test( text ) ) {
				if ( list && list.items === 1 && ! listed ) {
					report(
						'RM-64',
						list.number,
						'Do not use a list for a single item.',
						`${ section.key }:${ list.number }`
					);
				}
				list = null;
			}

			if ( trimmed === '' ) {
				return;
			}
			const sub = trimmed.match( /^=\s*(.+?)\s*=$/ );
			count( sub ? sub[ 1 ] : text );
			const key = `${ section.key }:${ trimmed.slice( 0, 30 ) }`;

			if ( sub && sub[ 1 ].endsWith( '.' ) ) {
				report(
					'RM-61',
					line.number,
					'Do not end a heading with a period.',
					key
				);
			}
			if ( /^#{3,}\s/.test( text ) ) {
				report(
					'RM-40',
					line.number,
					'### does not open a section: use == Section == for sections and = Subheading = inside them.',
					key
				);
			}
			const next = body[ index + 1 ];
			if (
				! sub &&
				! isItem( text ) &&
				next &&
				! next.code &&
				next.text.trim() !== '' &&
				! isItem( next.text ) &&
				! /^\s*=.*=\s*$/.test( next.text )
			) {
				report(
					'RM-38',
					line.number,
					'Do not wrap long lines: the directory keeps a single line break. Leave a blank line between paragraphs.',
					key
				);
			}

			const clean = prose( text );
			for ( const [ , tag ] of clean.matchAll(
				/<\/?([a-z][a-z0-9]*)\b/gi
			) ) {
				if ( ! ALLOWED_HTML.includes( tag.toLowerCase() ) ) {
					report(
						'RM-39',
						line.number,
						`The directory removes <${ tag }>.`,
						`${ key }:${ tag.toLowerCase() }`
					);
				}
			}
			if ( clean.includes( '<!--' ) ) {
				report(
					'RM-39',
					line.number,
					'The directory removes HTML comments.',
					`${ key }:comment`
				);
			}
			const url = clean.match( /https?:\/\/\S+/ );
			if ( url && ! VIDEO_LINE.test( text ) ) {
				report(
					'RM-41',
					line.number,
					`Write the link as [text](${ url[ 0 ] }).`,
					key
				);
			}
			if ( /!(\s|$)|…|\.\.\./.test( clean.replace( /!\[/g, '' ) ) ) {
				report(
					'RM-76',
					line.number,
					'Use exclamation points and ellipses only when needed.',
					key
				);
			}
		} );
		if ( list && list.items === 1 && ! listed ) {
			report(
				'RM-64',
				list.number,
				'Do not use a list for a single item.',
				`${ section.key }:${ list.number }`
			);
		}
	}

	if ( ! source ) {
		report(
			'RM-47',
			1,
			'Link to the source code and its build tools on GitHub.'
		);
	}
	if ( ! forum ) {
		report(
			'RM-69',
			1,
			'Link to the support forum (https://wordpress.org/support/plugin/<slug>/).',
			'forum'
		);
	}
	if ( ! readme.headers.some( ( header ) => header.key === 'license' ) ) {
		report( 'RM-69', 1, 'Keep the License header.', 'license' );
	}

	for ( const [ word, times ] of Object.entries( counts ) ) {
		if ( times > REPEAT_WARNING ) {
			report(
				'RM-48',
				1,
				`"${ word }" appears ${ times } times; more than ${ REPEAT_WARNING } looks like keyword stuffing.`,
				word,
				times >= REPEAT_ERROR ? 'error' : 'recommendation'
			);
		}
	}
}

/**
 * Checks a readme.
 *
 * @param {string} text                   Contents of readme.txt.
 * @param {Object} options                Options.
 * @param {string} [options.pluginHeader] Contents of the main plugin file, for
 *                                        the rules that compare both.
 * @return {Object[]} Violations, in line order.
 */
export function checkReadme( text, { pluginHeader = '' } = {} ) {
	const found = [];
	const bytes = Buffer.byteLength( text, 'utf8' );

	if ( text.startsWith( '\uFEFF' ) ) {
		found.push(
			violation(
				'RM-43',
				1,
				'Remove the byte order mark (BOM): save as UTF-8 without BOM.',
				'bom'
			)
		);
	}
	if ( text.includes( '\r' ) ) {
		found.push(
			violation( 'RM-43', 1, 'Use LF line endings, not CRLF.', 'crlf' )
		);
	}
	if ( bytes > SIZE_LIMIT ) {
		found.push(
			violation(
				'RM-44',
				1,
				`The readme is ${ bytes } bytes; keep it under ${ SIZE_LIMIT } (12k).`
			)
		);
	}

	const readme = parseReadme( text.replace( /^\uFEFF/, '' ) );
	const report = ( ...args ) => found.push( violation( ...args ) );
	checkHeader( readme, pluginHeader, report );
	checkShortDescription( readme, report );
	checkSections( readme, report );
	checkListedSections( readme, report );
	checkProse( readme, report );

	return found.sort( ( a, b ) => a.line - b.line );
}

/**
 * Checks the readme.txt of a plugin directory against its main file.
 *
 * @param {string} dir Plugin directory.
 * @return {Object[]} Violations.
 */
export function checkPluginDir( dir ) {
	const readme = join( dir, 'readme.txt' );
	if ( ! existsSync( readme ) ) {
		return [
			violation(
				'RM-72',
				0,
				'There is no readme.txt in the plugin root.'
			),
		];
	}
	const main = join( dir, MAIN_FILE );
	const found = checkReadme( readFileSync( readme, 'utf8' ), {
		pluginHeader: existsSync( main ) ? readFileSync( main, 'utf8' ) : '',
	} );
	// Exact name: README.md (GitHub) is not in the zip, and existsSync() ignores
	// case on macOS.
	if ( readdirSync( dir ).includes( 'readme.md' ) ) {
		found.unshift(
			violation(
				'RM-72',
				0,
				'Remove readme.md: with both, the directory reads readme.txt.',
				'readme.md'
			)
		);
	}
	return found;
}

/**
 * Compares violations with a baseline of ids (tests/js/readme-baseline.json).
 * Recommendations are left out (ADR 0117).
 *
 * @param {Object[]} found    Violations.
 * @param {string[]} baseline Ids allowed today.
 * @return {Object} `{ added, gone }`: ids not in the baseline, and baseline ids
 *                  that no longer happen.
 */
export function compareWithBaseline( found, baseline ) {
	const ids = found
		.filter( ( v ) => v.severity !== 'recommendation' )
		.map( ( v ) => v.id );
	return {
		added: ids.filter( ( id ) => ! baseline.includes( id ) ),
		gone: baseline.filter( ( id ) => ! ids.includes( id ) ),
	};
}

if ( import.meta.url === pathToFileURL( process.argv[ 1 ] ?? '' ).href ) {
	const args = process.argv.slice( 2 );
	const dir = resolve(
		args.find( ( arg ) => ! arg.startsWith( '--' ) ) ?? '.'
	);
	const found = checkPluginDir( dir );
	if ( args.includes( '--json' ) ) {
		process.stdout.write( JSON.stringify( found, null, '\t' ) + '\n' );
	} else {
		for ( const v of found ) {
			process.stdout.write(
				`readme.txt:${ v.line } ${ v.rule } ${ v.severity } ${ v.message } [${ v.source }]\n`
			);
		}
	}
	process.exitCode = found.some( ( v ) => v.severity === 'error' ) ? 1 : 0;
}
