import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// The view script of the player block and the code it copies from the player
// (ADR 0097). The editor scripts (index.js, edit.js) have no unit tests: the
// e2e of the editor covers them.
export default defineConfig( {
	resolve: {
		alias: {
			'src/core': fileURLToPath(
				new URL( './src/core', import.meta.url )
			),
			'src/types': fileURLToPath(
				new URL( './src/types', import.meta.url )
			),
			'src/test': fileURLToPath(
				new URL( './src/test', import.meta.url )
			),
		},
	},
	test: {
		environment: 'happy-dom',
		include: [ 'src/**/*.test.ts' ],
		restoreMocks: true,
		coverage: {
			provider: 'v8',
			include: [ 'src/**/*.ts' ],
			// Tests and fakes have no logic of their own, and view.ts only
			// registers the store with the runtime of core.
			exclude: [ 'src/**/*.test.ts', 'src/test/**', 'src/view.ts' ],
			reporter: [ 'text-summary', 'html', 'json-summary' ],
			// The minimum of .claude/rules/testing.md for the view script.
			thresholds: { lines: 85 },
		},
	},
} );
