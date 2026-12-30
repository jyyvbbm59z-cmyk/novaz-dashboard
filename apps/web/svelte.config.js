import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		// En local se usa el entorno «local» de wrangler.jsonc (sin Workers AI)
		// NOVAZ_ESTADO: otra carpeta de datos, para probar sin tocar los de siempre
		adapter: adapter({ platformProxy: { environment: 'local', ...(process.env.NOVAZ_ESTADO ? { persist: { path: process.env.NOVAZ_ESTADO } } : {}) } }),
		alias: { $comp: 'src/lib/components' }
	}
};

export default config;
