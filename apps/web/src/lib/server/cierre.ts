// Cerrar el taller: lo que queda fuera, lo que se queda a medias y lo que se va hoy.
import { dePaso, describirUbicacion, enMarcha, estadoBasura, sinVolver } from '@novaz/core';
import * as s from '@novaz/core/schema';
import { and, desc, eq, inArray, isNotNull, isNull, lte, ne } from 'drizzle-orm';
import { cargarPlano } from './ubicaciones';
import { soloVisibles } from './usuarios';

type Locals = App.Locals;

/** Las faenas en marcha, con lo que sigue fuera y dónde va cada cosa. */
async function trabajos(locals: Locals) {
	if (!locals.permisos.includes('inventario')) return [];
	const { db, hoy } = locals;
	const abiertas = soloVisibles(locals.yo, await db.select().from(s.faenas).where(isNull(s.faenas.cerrada)), (f) => f.vehiculoId).filter((f) => enMarcha(f, hoy));
	if (!abiertas.length) return [];
	const ids = [...new Set(abiertas.flatMap((f) => sinVolver(f.lineas).map((l) => l.articuloId!)))];
	const [articulos, plano, vehiculos] = await Promise.all([
		ids.length ? db.select().from(s.articulos).where(inArray(s.articulos.id, ids)) : [],
		cargarPlano(db),
		db.select({ id: s.vehiculos.id, alias: s.vehiculos.alias }).from(s.vehiculos)
	]);
	return abiertas.map((f) => ({
		id: f.id,
		titulo: f.titulo,
		vehiculo: vehiculos.find((v) => v.id === f.vehiculoId)?.alias ?? null,
		falta: f.falta,
		noArrancar: f.noArrancar,
		fuera: f.lineas
			.map((l, i) => ({ l, i, a: articulos.find((a) => a.id === l.articuloId) }))
			.filter((x) => sinVolver([x.l]).length)
			.map(({ l, i, a }) => ({ i, nombre: a?.nombre ?? l.texto, codigo: a ? describirUbicacion(a, plano.zonas, plano.muebles, plano.contenedores).codigo : null }))
			.sort((a, b) => (a.codigo ?? 'zz').localeCompare(b.codigo ?? 'zz', 'es'))
	}));
}

/** Lo de casa y lo prestado que ya ha cumplido su día: se va en este viaje. */
async function seVanHoy(locals: Locals) {
	if (!locals.permisos.includes('inventario')) return [];
	const filas = await locals.db.select().from(s.articulos).where(and(isNotNull(s.articulos.paso), ne(s.articulos.paso, 'montar'), ne(s.articulos.estado, 'baja'), lte(s.articulos.hasta, locals.hoy)));
	if (!filas.length) return [];
	const plano = await cargarPlano(locals.db);
	return dePaso(filas.map((a) => ({ ...a, cantidad: 1 })), locals.hoy).map(({ a, dias }) => ({ id: a.id, nombre: a.nombre, paso: a.paso!, dias, codigo: describirUbicacion(a, plano.zonas, plano.muebles, plano.contenedores).codigo }));
}

/** Lo que se ha hecho hoy, sacado de lo que ya está apuntado: aquí no se escribe nada. */
async function hechoHoy(locals: Locals) {
	const { db, hoy } = locals;
	const ver = (p: (typeof locals.permisos)[number]) => locals.permisos.includes(p);
	const [tareas, faenas, entradas, gastos] = await Promise.all([
		db.select({ titulo: s.tareasLocal.titulo }).from(s.tareasLocal).where(and(eq(s.tareasLocal.estado, 'hecha'), eq(s.tareasLocal.fechaHecha, hoy))),
		ver('inventario') ? db.select({ titulo: s.faenas.titulo, vehiculoId: s.faenas.vehiculoId }).from(s.faenas).where(eq(s.faenas.cerrada, hoy)) : [],
		ver('vehiculos') ? db.select({ titulo: s.entradas.titulo, vehiculoId: s.entradas.vehiculoId }).from(s.entradas).where(eq(s.entradas.fecha, hoy)) : [],
		ver('dinero') ? db.select({ importe: s.movimientos.importeCent }).from(s.movimientos).where(and(eq(s.movimientos.tipo, 'gasto'), eq(s.movimientos.fecha, hoy), isNull(s.movimientos.cuadreSaldoCent))) : []
	]);
	// Una faena cerrada también deja su entrada en el historial: se cuenta una vez
	const cosas = [...tareas, ...soloVisibles(locals.yo, [...faenas, ...entradas], (x) => x.vehiculoId)].map((x) => x.titulo);
	return { cosas: [...new Set(cosas)], gastado: gastos.reduce((t, g) => t + g.importe, 0) };
}

export async function cargarCierre(locals: Locals) {
	const [faenas, seVan, hecho, cierres] = await Promise.all([
		trabajos(locals),
		seVanHoy(locals),
		hechoHoy(locals),
		locals.db.select().from(s.cierres).orderBy(desc(s.cierres.fecha))
	]);
	return {
		faenas,
		seVan,
		hecho,
		cerrado: cierres.find((c) => c.fecha === locals.hoy) ?? null,
		// Lo de hoy no cuenta: si se cierra dos veces, la pregunta es la misma
		basura: estadoBasura(cierres.filter((c) => c.fecha < locals.hoy), locals.hoy, locals.ajustes.basuraDias)
	};
}

/** Cerrar dos veces el mismo día es el mismo cierre (y la basura que ya salió, salió). */
export async function cerrarTaller(locals: Locals, basura: boolean) {
	const fuera = (await trabajos(locals)).reduce((n, f) => n + f.fuera.length, 0);
	await locals.db
		.insert(s.cierres)
		.values({ fecha: locals.hoy, basura, fuera })
		.onConflictDoUpdate({ target: s.cierres.fecha, set: { basura, fuera } });
	return fuera;
}
