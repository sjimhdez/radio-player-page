// The copies of player/src/core log in development builds with Vite's
// import.meta.env.DEV; webpack.config.js replaces it with false (ADR 0097).
interface ImportMeta {
	readonly env: {
		readonly DEV: boolean;
	};
}
