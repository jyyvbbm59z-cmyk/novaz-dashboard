import { error, json } from '@sveltejs/kit';
import { vehiculosBot } from '$lib/server/bot';
import { oir, SinCerebro } from '$lib/server/cerebro';
import { transcribir } from '$lib/server/ia';

const MAX_BYTES = 6 * 1024 * 1024;

/** Lo que se ha dicho → texto. Primero en casa; si no contesta, con la IA de Cloudflare. */
export const POST = async ({ request, locals, platform }) => {
	const audio = await request.arrayBuffer();
	if (audio.byteLength < 500) error(400, 'No se ha grabado nada');
	if (audio.byteLength > MAX_BYTES) error(413, 'Demasiado largo: dímelo en menos de un par de minutos');
	// Frases como las que se dicen, no una lista: con una lista, el modelo se pone a recitarla cuando no entiende
	const alias = (await vehiculosBot(locals)).slice(0, 8).map((v) => v.alias).join(', ');
	const pista = `En el taller: ${alias}. ¿Dónde está la dinamométrica? Abro el cajón tres del C1. Está en la balda dos del A1, o en la cesta uno del C3. Tornillos del cinco y un vaso del trece. He comprado una batería DeWalt. Una brida, una lima, cinta aislante y Loctite. Vale, apúntalo. Ya está. Ordénalo. Deshazlo.`;
	try {
		return json({ texto: await oir(audio, pista), donde: 'casa' });
	} catch (e) {
		if (!(e instanceof SinCerebro)) throw e;
		const ai = platform?.env.AI;
		if (!ai) error(503, `La IA de casa ${e.message}. Escríbemelo.`);
		return json({ texto: await transcribir(ai, audio), donde: 'nube' });
	}
};
