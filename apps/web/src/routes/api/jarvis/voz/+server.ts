import { error } from '@sveltejs/kit';
import { paraLeer } from '@novaz/core';
import { hablar, SinCerebro } from '$lib/server/cerebro';

/** Lo que contesta Jarvis, con su voz (la pone el servidor de casa). Sin ella, el aparato habla con la suya. */
export const POST = async ({ request }) => {
	const c = (await request.json().catch(() => null)) as { texto?: unknown } | null;
	const texto = typeof c?.texto === 'string' ? paraLeer(c.texto).slice(0, 1200) : '';
	if (!texto) error(400, 'Nada que decir');
	try {
		return new Response(await hablar(texto), { headers: { 'content-type': 'audio/wav', 'cache-control': 'no-store' } });
	} catch (e) {
		if (e instanceof SinCerebro) error(503, `La voz de casa ${e.message}`);
		throw e;
	}
};
