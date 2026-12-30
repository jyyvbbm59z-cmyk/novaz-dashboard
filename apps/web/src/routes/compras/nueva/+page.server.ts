import { describirUbicacion } from '@novaz/core';
import * as s from '@novaz/core/schema';
import { eq } from 'drizzle-orm';
import { accion } from '$lib/server/form';
import { cargarInventario, registrarCompra } from '$lib/server/inventario';
import { cargarPlano } from '$lib/server/ubicaciones';

export const load = async ({ locals, url }) => {
	const itemId = Number(url.searchParams.get('item')) || null;
	const [inventario, plano, item] = await Promise.all([
		cargarInventario(locals.db),
		cargarPlano(locals.db),
		itemId ? locals.db.select().from(s.listaCompra).where(eq(s.listaCompra.id, itemId)).get() : null
	]);
	return {
		verDinero: locals.permisos.includes('dinero'),
		plano,
		// Lo justo para reconocer lo que ya hay (sin precios)
		articulos: inventario
			.filter((a) => a.estado !== 'baja')
			.map(({ id, tipo, nombre, marca, categoria, alias, muebleId, nivel, zonaId, contenedorId, cantidad, unidad, ...a }) => ({
				id, tipo, nombre, marca, categoria, alias, muebleId, nivel, zonaId, contenedorId, cantidad, unidad,
				codigo: describirUbicacion({ zonaId, muebleId, nivel, contenedorId, ubicacion: a.ubicacion }, plano.zonas, plano.muebles, plano.contenedores).codigo
			})),
		// Desde la lista de la compra: ya viene escrito lo que era
		item: item && !item.comprado ? { id: item.id, texto: item.texto, cantidad: item.cantidad } : null
	};
};

export const actions = {
	guardar: accion(async ({ request, locals }) => {
		const { movimientoId, articuloIds } = await registrarCompra(locals, await request.formData());
		return { movimientoId, articuloIds, momento: 'tareaHecha' };
	})
};
