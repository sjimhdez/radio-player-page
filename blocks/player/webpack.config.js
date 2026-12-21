/**
 * Build of the player block: the editor script (index.js) and the view script
 * module (view.ts, ADR 0096).
 *
 * With --experimental-modules, wp-scripts exports [scripts, modules]. Both name
 * their lazy chunks "<name>.js?ver=<hash>", so the module's (hls.js, dashjs) go
 * to a folder of their own. block.json lives next to render.php, not in src/,
 * so the module entry is set here.
 */
const fs = require( 'node:fs' );
const { DefinePlugin } = require( 'webpack' );
const path = require( 'node:path' );
const [
	scripts,
	modules,
] = require( '@wordpress/scripts/config/webpack.config' );

// The copies of player/src/core keep their `src/core/...` imports (ADR 0097).
const resolve = ( config ) => ( {
	...config.resolve,
	alias: {
		...config.resolve?.alias,
		'src/core': path.resolve( __dirname, 'src/core' ),
		'src/types': path.resolve( __dirname, 'src/types' ),
	},
} );

/**
 * Writes build/licenses.md: the name, version, license and license text of each
 * package the view script bundles (hls.js, dashjs), as player/dist does (K93).
 */
class LicensesPlugin {
	apply( compiler ) {
		const { RawSource } = compiler.webpack.sources;
		compiler.hooks.thisCompilation.tap(
			'LicensesPlugin',
			( compilation ) => {
				compilation.hooks.processAssets.tap(
					{
						name: 'LicensesPlugin',
						stage: compiler.webpack.Compilation
							.PROCESS_ASSETS_STAGE_ADDITIONAL,
					},
					() => {
						const packages = new Map();
						for ( const module of compilation.modules ) {
							const match =
								/^(.*[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/.exec(
									module.resource ?? ''
								);
							if ( match ) {
								packages.set( match[ 1 ], true );
							}
						}
						const sections = [ ...packages.keys() ]
							.map( ( dir ) => {
								const pkg = JSON.parse(
									fs.readFileSync(
										path.join( dir, 'package.json' ),
										'utf8'
									)
								);
								const file = fs
									.readdirSync( dir )
									.find( ( name ) =>
										/^licen[cs]e/i.test( name )
									);
								const text = file
									? fs
											.readFileSync(
												path.join( dir, file ),
												'utf8'
											)
											.trim()
									: '';
								return `## ${ pkg.name } - ${ pkg.version } (${ pkg.license })\n\n${ text }\n`;
							} )
							.sort();
						compilation.emitAsset(
							'licenses.md',
							new RawSource(
								`# Licenses\n\nThe view script of the player block bundles dependencies which contain the following licenses:\n\n${ sections.join(
									'\n'
								) }`
							)
						);
					}
				);
			}
		);
	}
}

module.exports = [
	scripts,
	{
		...modules,
		entry: { view: './src/view.ts' },
		resolve: resolve( modules ),
		plugins: [
			...modules.plugins,
			// The copies of player/src/core log only in Vite's development builds.
			new DefinePlugin( { 'import.meta.env.DEV': 'false' } ),
			new LicensesPlugin(),
		],
		// hls.js and dashjs are large, but only load on Play with their protocol; the
		// budget of the view script is scripts/check-size.mjs.
		performance: {
			...modules.performance,
			assetFilter: ( name ) => ! name.startsWith( 'chunks/' ),
		},
		output: {
			...modules.output,
			chunkFilename: 'chunks/[name].js?ver=[chunkhash]',
		},
	},
];
