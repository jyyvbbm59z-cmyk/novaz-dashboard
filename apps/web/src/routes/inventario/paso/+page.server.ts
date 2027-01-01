import { accion, leer } from '$lib/server/form';
import { alargar, dejar, quedarse, salir } from '$lib/server/paso';

export const actions = {
	dejar: accion(async ({ request, locals }) => ({ mensaje: 'Apuntado', articuloId: await dejar(locals, await request.formData()) })),
	alargar: accion(async ({ request, locals }) => {
		const f = leer(await request.formData());
		await alargar(locals, f.id('id'), f.fecha('hasta'));
		return { mensaje: 'Se queda hasta ese día' };
	}),
	salir: accion(async ({ request, locals }) => {
		await salir(locals, leer(await request.formData()).id('id'));
		return { mensaje: 'Un sitio libre', momento: 'tareaHecha' };
	}),
	quedarse: accion(async ({ request, locals }) => {
		await quedarse(locals, leer(await request.formData()).id('id'));
		return { mensaje: 'Ya es del taller: está en el inventario' };
	})
};
