/**
 * External dependencies
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve( __dirname, '../..' );

/** Blocks whose stylesheet uses color-mix(). */
const BLOCKS = [ 'now-playing', 'schedule' ];

/**
 * The rules of a minified stylesheet: selector and declarations, with the
 * rules inside an `@supports not (…color-mix…)` block apart.
 *
 * @param {string} css Minified CSS.
 * @return {{ rules: Array<{selector: string, declarations: string[]}>, fallbacks: Array<{selector: string, declarations: string[]}> }} The rules.
 */
function parse( css ) {
	const toRules = ( text ) =>
		Array.from( text.matchAll( /([^{}]+)\{([^{}]*)\}/g ) ).map(
			( match ) => ( {
				selector: match[ 1 ].trim(),
				declarations: match[ 2 ]
					.split( ';' )
					.map( ( declaration ) => declaration.trim() ),
			} )
		);
	const supports =
		/@supports not \(color:color-mix\([^)]*\)\)\{((?:[^{}]*\{[^}]*\})*)\}/g;
	const fallbacks = Array.from( css.matchAll( supports ) ).flatMap(
		( match ) => toRules( match[ 1 ] )
	);
	return { rules: toRules( css.replace( supports, '' ) ), fallbacks };
}

/**
 * The property of a declaration.
 *
 * @param {string} declaration Such as `border-top:1px solid red`.
 * @return {string} Its property.
 */
const property = ( declaration ) => declaration.split( ':' )[ 0 ];

describe( 'color-mix() in the block stylesheets', () => {
	// A browser without color-mix() drops the whole declaration: a shorthand
	// such as border-top loses its style and width too, so it needs the same
	// property before it or in @supports not, without color-mix().
	it.each( BLOCKS )( '%s has a fallback for each color-mix()', ( block ) => {
		const css = readFileSync(
			join( ROOT, 'blocks', block, 'build', 'style-index.css' ),
			'utf8'
		);
		const { rules, fallbacks } = parse( css );
		const missing = [];
		for ( const { selector, declarations } of rules ) {
			declarations.forEach( ( declaration, index ) => {
				if ( ! declaration.includes( 'color-mix(' ) ) {
					return;
				}
				const name = property( declaration );
				const plain = ( other ) =>
					property( other ) === name &&
					! other.includes( 'color-mix(' );
				// The same property before it, or in @supports not for the
				// same selector.
				const fallback =
					declarations.slice( 0, index ).some( plain ) ||
					fallbacks.some(
						( rule ) =>
							rule.selector === selector &&
							rule.declarations.some( plain )
					);
				if ( ! fallback ) {
					missing.push( `${ selector } { ${ declaration } }` );
				}
			} );
		}
		expect( missing ).toEqual( [] );
	} );
} );
