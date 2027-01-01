import * as s from '@novaz/core/schema';
import { plantaDe, describirUbicacion } from '@novaz/core';
import { error } from '@sveltejs/kit';
import { asc, eq, inArray } from 'drizzle-orm';
import { accion, leer } from '$lib/server/form';
import { cargarInventario } from '$lib/server/inventario';
import { cargarPlano } from '$lib/server/ubicaciones';
import { esAjeno, veVehiculo } from '$lib/server/usuarios';
import { anadirLinea, cerrarFaena, comprarLinea, dejarAMedias, marcarLinea, marcarTodas, ponerDia, quitarLinea, resolverLinea } from '$lib/server/faenas';

export const load = async ({ locals, params }) => {
	const { db } = locals;
	const faena = await db.select().from(s.faenas).where(eq(s.faenas.id, Number(params.id))).get();
	if (!faena || (faena.vehiculoId && !veVehiculo(locals.yo, faena.vehiculoId))) error(404, 'Esa faena ya no existe');
	const verVehiculos = locals.permisos.includes('vehiculos');
	const [inventario, plano, procs, planes, pendientes] = await Promise.all([
		cargarInventario(db),
		cargarPlano(db),
		verVehiculos && faena.procedimientoIds.length ? db.select().from(s.procedimientos).where(inArray(s.procedimientos.id, faena.procedimientoIds)).orderBy(asc(s.procedimientos.titulo)) : [],
		verVehiculos && faena.planIds.length ? db.select({ id: s.planesMantenimiento.id, codigo: s.planesMantenimiento.codigo, nombre: s.planesMantenimiento.nombre, tareas: s.planesMantenimiento.tareas }).from(s.planesMantenimiento).where(inArray(s.planesMantenimiento.id, faena.planIds)) : [],
		verVehiculos && faena.pendienteIds.length ? db.select({ id: s.pendientes.id, titulo: s.pendientes.titulo, detalle: s.pendientes.detalle, estado: s.pendientes.estado }).from(s.pendientes).where(inArray(s.pendientes.id, faena.pendienteIds)) : []
	]);
	return {
		faena,
		plano,
		procs,
		planes,
		pendientes,
		puedeHistorial: verVehiculos && faena.vehiculoId != null && !esAjeno(locals.yo, faena.vehiculoId),
		articulos: inventario.map((a) => ({
			...a,
			sitio: describirUbicacion(a, plano.zonas, plano.muebles, plano.contenedores),
			planta: plantaDe(plano.muebles.find((m) => m.id === a.muebleId) ?? a, plano.zonas)
		}))
	};
};

const idDe = (params: { id: string }) => Number(params.id);

export const actions = {
	marcar: accion(async ({ request, locals, params }) => {
		const f = leer(await request.formData());
		await marcarLinea(locals, idDe(params), f.id('i'), f.texto('campo') === 'vuelta' ? 'vuelta' : 'sacada', f.bool('valor'));
		return {};
	}),
	todas: accion(async ({ request, locals, params }) => {
		await marcarTodas(locals, idDe(params), leer(await request.formData()).texto('campo') === 'vuelta' ? 'vuelta' : 'sacada');
		return {};
	}),
	resolver: accion(async ({ request, locals, params }) => {
		const f = leer(await request.formData());
		const articuloId = f.idOpcional('articuloId');
		await resolverLinea(locals, idDe(params), f.id('i'), articuloId);
		return { mensaje: articuloId ? 'Apuntado: la próxima vez ya lo sabrá' : 'A mano. No volverá a preguntar' };
	}),
	anadir: accion(async ({ request, locals, params }) => {
		await anadirLinea(locals, idDe(params), leer(await request.formData()).id('articuloId'));
		return { mensaje: 'Añadido a la faena' };
	}),
	quitar: accion(async ({ request, locals, params }) => {
		await quitarLinea(locals, idDe(params), leer(await request.formData()).id('i'));
		return {};
	}),
	dia: accion(async ({ request, locals, params }) => {
		const fecha = leer(await request.formData()).fecha('fecha');
		await ponerDia(locals, idDe(params), fecha);
		return { mensaje: fecha ? 'Apuntado en la agenda' : 'Sin día' };
	}),
	seguir: accion(async ({ request, locals, params }) => {
		const f = leer(await request.formData());
		await dejarAMedias(locals, idDe(params), f.texto('falta'), f.bool('noArrancar'));
		return {};
	}),
	comprar: accion(async ({ request, locals, params }) => ({ mensaje: await comprarLinea(locals, idDe(params), leer(await request.formData()).id('i')) })),
	cerrar: accion(async ({ request, locals, params }) => {
		const r = await cerrarFaena(locals, idDe(params), await request.formData());
		return { mensaje: r.perdidas ? `Faena cerrada. ${r.perdidas} sin encontrar: quedan en Control` : r.alHistorial ? 'Faena cerrada y apuntada en el historial' : 'Faena cerrada: todo en su sitio', momento: r.perdidas ? undefined : 'tareaHecha' };
	})
};
