// Las tareas del local y su puesta a cero.
import { lineaConPrecio, resumenPuesta, siguienteMarca, siguienteTareaLocal, textoZona } from '@novaz/core';
import * as s from '@novaz/core/schema';
import type { EstadoTareaLocal, TareaLocal } from '@novaz/core/schema';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { ErrorFormulario } from './form';
import { cerrarCompras, sincronizarCompras } from './inventario';
import { cargarPlano } from './ubicaciones';

type Locals = App.Locals;

/** Qué hacer con los pasos sin marcar al dar por hecha una tarea. */
export type PasosQueFaltan = 'hechos' | 'aparte' | null;

/**
 * Cambia el estado de una tarea del local. Con pasos sin marcar no se cierra sin más: o están hechos, o lo que falta
 * pasa a otra tarea (con su cinta y sus compras).
 */
export async function cambiarEstadoTarea(locals: Locals, id: number, estado: EstadoTareaLocal, faltan: PasosQueFaltan = null) {
	const { db, hoy } = locals;
	const t = await db.select().from(s.tareasLocal).where(eq(s.tareasLocal.id, id)).get();
	if (!t) throw new ErrorFormulario('Esa tarea ya no existe');
	const hecha = estado === 'hecha';
	const pendientes = t.pasos.filter((p) => !p.hecho);
	let pasos = t.pasos;
	let aparte = false;
	if (hecha && pendientes.length) {
		if (!faltan) throw new ErrorFormulario(pendientes.length === 1 ? `Queda un paso sin marcar: ${pendientes[0].texto}` : `Quedan ${pendientes.length} pasos sin marcar en «${t.titulo}»`);
		if (faltan === 'aparte') {
			if (pendientes.length === t.pasos.length) throw new ErrorFormulario('No hay ningún paso hecho: déjala abierta');
			pasos = t.pasos.filter((p) => p.hecho);
			aparte = true;
			const [resto] = await db
				.insert(s.tareasLocal)
				.values({ titulo: `Lo que falta: ${t.titulo.replace(/^Lo que falta: /, '')}`, tipo: t.tipo, zona: t.zona, prioridad: t.prioridad, fechaLimite: t.fechaLimite, marca: t.marca, pasos: pendientes })
				.returning({ id: s.tareasLocal.id });
			await db.update(s.listaCompra).set({ tareaLocalId: resto.id }).where(and(eq(s.listaCompra.tareaLocalId, id), eq(s.listaCompra.comprado, false)));
		} else pasos = t.pasos.map((p) => ({ ...p, hecho: true }));
	}
	await db
		.update(s.tareasLocal)
		.set({ estado, pasos, fechaHecha: hecha || estado === 'descartada' ? hoy : null, ...(aparte ? { marca: null } : {}) })
		.where(eq(s.tareasLocal.id, id));
	const lista = await db.select({ texto: s.listaCompra.texto, precio: s.listaCompra.precioEstimadoCent }).from(s.listaCompra).where(eq(s.listaCompra.tareaLocalId, id));
	if (hecha || estado === 'descartada') await cerrarCompras(db, { tareaLocalId: id });
	// Si se repite, se crea la siguiente (con lo que haya que volver a comprar)
	if (hecha && t.cadaMeses) {
		const [nueva] = await db
			.insert(s.tareasLocal)
			.values({
				titulo: t.titulo,
				tipo: t.tipo,
				detalle: t.detalle,
				zona: t.zona,
				prioridad: t.prioridad,
				cadaMeses: t.cadaMeses,
				fechaLimite: siguienteTareaLocal(hoy, t.cadaMeses),
				pasos: t.pasos.map((p) => ({ ...p, hecho: false }))
			})
			.returning({ id: s.tareasLocal.id });
		if (lista.length) await sincronizarCompras(db, lista.map((l) => lineaConPrecio(l.texto, l.precio)).join('\n'), { tareaLocalId: nueva.id });
	}
	if (!hecha) return { mensaje: 'Actualizada' };
	const avisos = [aparte ? 'Hecha. Lo que faltaba, en otra tarea' : t.cadaMeses ? `Hecha. La siguiente, dentro de ${t.cadaMeses} meses` : 'Hecha'];
	if (t.marca && !aparte) avisos.push(`arranca la cinta ${t.marca}`);
	return { mensaje: avisos.join(': '), momento: 'faseCompletada' };
}

// ─── Puesta a cero ───────────────────────────────────────────────────────────

/** Cómo va la puesta a cero, con las fotos de cada balda. */
export async function cargarPuesta(locals: Locals) {
	const { db } = locals;
	const conFotos = locals.permisos.includes('inventario');
	const [plano, articulos, puestas, baldas, fotos] = await Promise.all([
		cargarPlano(db),
		db.select({ muebleId: s.articulos.muebleId, nivel: s.articulos.nivel }).from(s.articulos),
		db.select().from(s.puestaZonas),
		db.select().from(s.puestaBaldas),
		db.select({ id: s.adjuntos.id, entidadId: s.adjuntos.entidadId, clave: s.adjuntos.clave }).from(s.adjuntos).where(eq(s.adjuntos.entidad, 'balda')).orderBy(desc(s.adjuntos.id))
	]);
	// De la más nueva a la más vieja: se queda la última de cada balda
	const ultima = new Map<number, string>();
	for (const f of fotos) if (!ultima.has(f.entidadId)) ultima.set(f.entidadId, f.clave);
	return {
		plano,
		resumen: resumenPuesta({ zonas: plano.zonas, muebles: plano.muebles, articulos, puestas, baldas: baldas.map((b) => ({ ...b, foto: ultima.get(b.id) ?? null })), conFotos })
	};
}

/** Apunta un paso de la zona (o lo quita). */
export async function marcarPasoZona(db: Locals['db'], zonaId: number, cambios: Partial<Omit<typeof s.puestaZonas.$inferInsert, 'zonaId'>>) {
	await db.insert(s.puestaZonas).values({ zonaId, ...cambios }).onConflictDoUpdate({ target: s.puestaZonas.zonaId, set: cambios });
}

/** La ficha de una balda en la puesta a cero (se crea la primera vez). */
export async function fichaBalda(db: Locals['db'], muebleId: number, nivel: number | null, cambios: Partial<Pick<typeof s.puestaBaldas.$inferInsert, 'estado' | 'repasada'>> = {}) {
	const ya = await db
		.select({ id: s.puestaBaldas.id })
		.from(s.puestaBaldas)
		.where(and(eq(s.puestaBaldas.muebleId, muebleId), nivel == null ? isNull(s.puestaBaldas.nivel) : eq(s.puestaBaldas.nivel, nivel)))
		.get();
	if (ya) {
		if (Object.keys(cambios).length) await db.update(s.puestaBaldas).set(cambios).where(eq(s.puestaBaldas.id, ya.id));
		return ya.id;
	}
	const [b] = await db.insert(s.puestaBaldas).values({ muebleId, nivel, ...cambios }).returning({ id: s.puestaBaldas.id });
	return b.id;
}

/** Le pone número de cinta (si no lo tiene) y la deja en esa zona. Devuelve el número. */
export async function ponerCinta(db: Locals['db'], tarea: Pick<TareaLocal, 'id' | 'marca'>, zona: { codigo: string; nombre: string }) {
	const marca = tarea.marca ?? siguienteMarca(await db.select({ marca: s.tareasLocal.marca }).from(s.tareasLocal));
	await db.update(s.tareasLocal).set({ marca, zona: textoZona(zona) }).where(eq(s.tareasLocal.id, tarea.id));
	return marca;
}
