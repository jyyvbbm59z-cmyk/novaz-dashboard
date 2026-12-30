import { accion, ErrorFormulario, leer } from '$lib/server/form';
import { cargarFaenas, crearFaena, opcionesFaena } from '$lib/server/faenas';
import * as s from '@novaz/core/schema';
import { eq } from 'drizzle-orm';

export const load = async ({ locals }) => {
	const [faenas, opciones] = await Promise.all([cargarFaenas(locals), opcionesFaena(locals)]);
	return { ...faenas, opciones };
};

export const actions = {
	crear: accion(async ({ request, locals }) => {
		const faenaId = await crearFaena(locals, await request.formData());
		return { mensaje: 'Lista preparada', faenaId };
	}),
	borrar: accion(async ({ request, locals }) => {
		const id = leer(await request.formData()).id('id');
		if (![...(await cargarFaenas(locals)).abiertas].some((f) => f.id === id)) throw new ErrorFormulario('Esa faena ya no está abierta');
		await locals.db.delete(s.faenas).where(eq(s.faenas.id, id));
		return { mensaje: 'Faena borrada' };
	})
};
