import { error } from '@sveltejs/kit';
import { conversar, type EventoJarvis, type Turno } from '$lib/server/jarvis';

/** Una frase para Jarvis → lo que va haciendo, línea a línea (JSON por línea), hasta su respuesta. */
export const POST = async ({ request, locals, platform }) => {
	const c = (await request.json().catch(() => null)) as { texto?: unknown; historial?: unknown; pendientes?: unknown } | null;
	const texto = typeof c?.texto === 'string' ? c.texto.trim().slice(0, 1000) : '';
	if (!texto) error(400, 'No me has dicho nada');
	const historial = (Array.isArray(c?.historial) ? c.historial : []).filter((h): h is Turno => (h?.rol === 'yo' || h?.rol === 'jarvis') && typeof h?.texto === 'string').slice(-8);
	const pendientes = (Array.isArray(c?.pendientes) ? c.pendientes : []).filter((x): x is number => Number.isInteger(x)).slice(0, 20);

	const cod = new TextEncoder();
	let abierto = true;
	const cuerpo = new ReadableStream<Uint8Array>({
		// Ha cancelado o se ha ido: no se sigue pensando
		cancel() {
			abierto = false;
		},
		async start(control) {
			const emitir = (e: EventoJarvis) => {
				if (!abierto) throw new Error('cancelado');
				control.enqueue(cod.encode(JSON.stringify(e) + '\n'));
			};
			try {
				await conversar(locals, platform?.env.AI, texto, historial, pendientes, emitir);
			} catch (e) {
				if (!abierto) return;
				console.error('Jarvis:', e);
				emitir({ t: 'fin', texto: 'Algo ha fallado. No he apuntado nada.', voz: 'Algo ha fallado. No he apuntado nada.', cerebro: 'casa' });
			}
			abierto = false;
			control.close();
		}
	});
	return new Response(cuerpo, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } });
};
