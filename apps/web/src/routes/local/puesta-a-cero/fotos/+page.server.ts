import { describirUbicacion } from '@novaz/core';
import { error } from '@sveltejs/kit';
import { accion, leer } from '$lib/server/form';
import { cargarInventario } from '$lib/server/inventario';
import { cargarPuesta, fichaBalda } from '$lib/server/local';

export const load = async ({ locals }) => {
	if (!locals.permisos.includes('inventario')) error(403, 'Hace falta el permiso «Inventario y compras»');
	const [{ resumen, plano }, inventario] = await Promise.all([cargarPuesta(locals), cargarInventario(locals.db)]);
	return {
		porRepasar: resumen.porRepasar,
		articulos: inventario.filter((a) => a.estado !== 'baja').map((a) => ({ id: a.id, nombre: a.nombre, marca: a.marca, muebleId: a.muebleId, nivel: a.nivel, contenedorId: a.contenedorId, sitio: describirUbicacion(a, plano.zonas, plano.muebles, plano.contenedores) }))
	};
};

export const actions = {
	repasada: accion(async ({ request, locals }) => {
		const f = leer(await request.formData());
		await fichaBalda(locals.db, f.id('muebleId'), f.entero('nivel'), { repasada: locals.hoy });
		return {};
	})
};
