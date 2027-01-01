import { leerListaTareas, ordenarTareasLocal } from '@novaz/core';
import * as s from '@novaz/core/schema';
import { ESTADOS_TAREA_LOCAL, PRIORIDADES, TIPOS_TAREA_LOCAL, type EstadoTareaLocal, type Prioridad, type TipoTareaLocal } from '@novaz/core/schema';
import { asc, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { borrarMovimiento, guardarMovimiento } from '$lib/server/acciones';
import { adjuntosDe, borrarAdjuntos, borrarAdjuntosDe } from '$lib/server/adjuntos';
import { accion, ErrorFormulario, leer } from '$lib/server/form';
import { sincronizarCompras } from '$lib/server/inventario';
import { cambiarEstadoTarea, cargarPuesta } from '$lib/server/local';

export const load = async ({ locals }) => {
	const { db, hoy } = locals;
	const [tareas, gastos, compras, { resumen }] = await Promise.all([
		db.select().from(s.tareasLocal).orderBy(desc(s.tareasLocal.creado)),
		db.select().from(s.movimientos).where(isNotNull(s.movimientos.tareaLocalId)),
		db.select().from(s.listaCompra).where(isNotNull(s.listaCompra.tareaLocalId)).orderBy(asc(s.listaCompra.id)),
		cargarPuesta(locals)
	]);
	const abiertas = ordenarTareasLocal(tareas.filter((t) => t.estado === 'pendiente' || t.estado === 'en_curso'), hoy);
	const cerradas = tareas.filter((t) => t.estado === 'hecha' || t.estado === 'descartada').sort((a, b) => (b.fechaHecha ?? '').localeCompare(a.fechaHecha ?? ''));
	const gastosDe: Record<number, typeof gastos> = {};
	for (const g of gastos) (gastosDe[g.tareaLocalId!] ??= []).push(g);
	return {
		abiertas,
		cerradas,
		gastosDe,
		compras,
		puesta: { hechas: resumen.hechas, total: resumen.total, siguiente: resumen.siguiente?.zona ?? null, empezada: resumen.zonas.some((z) => z.empezada || z.terminada) },
		fotos: await adjuntosDe(db, 'local', tareas.map((t) => t.id)),
		zonas: [...new Set(tareas.map((t) => t.zona).filter((z): z is string => Boolean(z)))].sort(),
		// Zonas del plano del local, para proponerlas al apuntar dónde es la tarea
		zonasPlano: (await locals.db.select({ codigo: s.zonas.codigo, nombre: s.zonas.nombre }).from(s.zonas).orderBy(s.zonas.orden)).map((z) => `${z.codigo} · ${z.nombre}`),
		gastoAnio: gastos.filter((g) => g.fecha.startsWith(hoy.slice(0, 4))).reduce((t, g) => t + g.importeCent, 0)
	};
};

export const actions = {
	guardar: accion(async ({ request, locals }) => {
		const fd = await request.formData();
		const f = leer(fd);
		const id = f.idOpcional('id');
		const prioridad = f.texto('prioridad') as Prioridad;
		const tipo = f.texto('tipo') as TipoTareaLocal;
		const pasos = (f.texto('pasos') ?? '')
			.split('\n')
			.map((t) => t.replace(/^[-*•]\s*/, '').trim())
			.filter(Boolean);
		const previos = id ? ((await locals.db.select({ pasos: s.tareasLocal.pasos }).from(s.tareasLocal).where(eq(s.tareasLocal.id, id)).get())?.pasos ?? []) : [];
		const valores = {
			titulo: f.obligatorio('titulo', 'qué hay que hacer'),
			tipo: TIPOS_TAREA_LOCAL.includes(tipo) ? tipo : ('mantenimiento' as const),
			detalle: f.texto('detalle'),
			zona: f.texto('zona'),
			prioridad: PRIORIDADES.includes(prioridad) ? prioridad : 'media',
			fechaLimite: f.fecha('fechaLimite'),
			cadaMeses: f.entero('cadaMeses'),
			// Conserva lo ya tachado de los pasos que siguen igual
			pasos: pasos.map((texto) => ({ texto, hecho: previos.find((p) => p.texto === texto)?.hecho ?? false }))
		};
		if (id) {
			await locals.db.update(s.tareasLocal).set(valores).where(eq(s.tareasLocal.id, id));
			await sincronizarCompras(locals.db, String(fd.get('compras') ?? ''), { tareaLocalId: id });
			return { mensaje: 'Guardado', tareaId: id };
		}
		const [t] = await locals.db.insert(s.tareasLocal).values(valores).returning({ id: s.tareasLocal.id });
		await sincronizarCompras(locals.db, String(fd.get('compras') ?? ''), { tareaLocalId: t.id });
		return { mensaje: 'Apuntada', tareaId: t.id };
	}),

	paso: accion(async ({ request, locals }) => {
		const f = leer(await request.formData());
		const id = f.id('id');
		const i = f.entero('indice') ?? -1;
		const t = await locals.db.select().from(s.tareasLocal).where(eq(s.tareasLocal.id, id)).get();
		if (!t || !t.pasos[i]) return {};
		const pasos = t.pasos.map((p, j) => (j === i ? { ...p, hecho: f.bool('hecho') } : p));
		await locals.db.update(s.tareasLocal).set({ pasos, estado: t.estado === 'pendiente' ? 'en_curso' : t.estado }).where(eq(s.tareasLocal.id, id));
		const fin = f.bool('hecho') && pasos.every((p) => p.hecho);
		return { momento: f.bool('hecho') ? 'tareaHecha' : undefined, ...(fin ? { mensaje: 'Todos los pasos hechos: ya la puedes cerrar' } : {}) };
	}),

	estado: accion(async ({ request, locals }) => {
		const f = leer(await request.formData());
		const estado = f.texto('estado') as EstadoTareaLocal;
		if (!ESTADOS_TAREA_LOCAL.includes(estado)) throw new ErrorFormulario('Estado no válido');
		const faltan = f.texto('faltan');
		return cambiarEstadoTarea(locals, f.id('id'), estado, faltan === 'hechos' || faltan === 'aparte' ? faltan : null);
	}),

	/** Muchas de golpe: una lista pegada, una tarea por línea. */
	lista: accion(async ({ request, locals }) => {
		const existentes = await locals.db.select({ titulo: s.tareasLocal.titulo }).from(s.tareasLocal).where(inArray(s.tareasLocal.estado, ['pendiente', 'en_curso']));
		const { tareas, repetidas } = leerListaTareas(leer(await request.formData()).obligatorio('texto', 'la lista'), existentes);
		if (!tareas.length) throw new ErrorFormulario(repetidas.length ? 'Ya estaban todas apuntadas' : 'No hay ninguna tarea en la lista');
		// D1 admite pocos parámetros por consulta: de diez en diez
		for (let i = 0; i < tareas.length; i += 10) await locals.db.insert(s.tareasLocal).values(tareas.slice(i, i + 10));
		return { mensaje: `${tareas.length} ${tareas.length === 1 ? 'tarea apuntada' : 'tareas apuntadas'}${repetidas.length ? `; ${repetidas.length} ya ${repetidas.length === 1 ? 'estaba' : 'estaban'}` : ''}` };
	}),

	gasto: accion(async ({ request, locals }) => {
		const fd = await request.formData();
		const tareaId = leer(fd).id('tareaId');
		const movId = await guardarMovimiento(locals, fd, { vehiculoId: null });
		await locals.db.update(s.movimientos).set({ tareaLocalId: tareaId }).where(eq(s.movimientos.id, movId));
		return { mensaje: 'Gasto apuntado', movimientoId: movId };
	}),

	borrarGasto: accion(async ({ request, locals, platform }) => {
		await borrarMovimiento(locals, leer(await request.formData()).id('id'), platform!.env.ARCHIVOS);
		return { mensaje: 'Gasto borrado' };
	}),

	borrar: accion(async ({ request, locals, platform }) => {
		const id = leer(await request.formData()).id('id');
		await borrarAdjuntosDe(locals.db, platform!.env.ARCHIVOS, 'local', id);
		await locals.db.update(s.movimientos).set({ tareaLocalId: null }).where(eq(s.movimientos.tareaLocalId, id));
		await locals.db.delete(s.tareasLocal).where(eq(s.tareasLocal.id, id));
		return { mensaje: 'Tarea borrada' };
	}),

	borrarAdjunto: accion(async ({ request, locals, platform }) => {
		await borrarAdjuntos(locals.db, platform!.env.ARCHIVOS, [leer(await request.formData()).id('id')]);
		return { mensaje: 'Archivo borrado' };
	})
};
