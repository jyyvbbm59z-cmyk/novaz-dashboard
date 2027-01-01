import * as s from '@novaz/core/schema';
import { and, desc, eq, gte, inArray, isNotNull, isNull, lte, ne, or } from 'drizzle-orm';
import { avanceRestauraciones } from '$lib/server/datos';
import { cargarAlertas, dePaso, diasEntre, estadoControl, faltanEnFaena, sinVolver, estadoTaller, sesionesRecomendadas, textoDias, type Nivel, type Permiso } from '@novaz/core';
import { libros } from '$lib/server/contabilidad';
import { cargarPuesta } from '$lib/server/local';
import { sinTrabajo } from '$lib/server/paso';
import { soloVisibles } from '$lib/server/usuarios';

/** Una cosa que hacer, venga de donde venga (papeles, revisiones, averías, el local, la compra). */
export interface Asunto {
	clave: string;
	nivel: Nivel | 'normal';
	titulo: string;
	contexto: string;
	cuando: string;
	href: string;
	/** Tarea del local: se puede tachar desde el inicio. */
	tareaLocalId?: number;
	/** Para ordenar dentro del mismo nivel (días hasta la fecha; sin fecha, al final). */
	orden: number;
}

const PESO: Record<Asunto['nivel'], number> = { vencido: 0, urgente: 1, pronto: 2, normal: 3, ok: 4 };

export const load = async ({ locals }) => {
	const { db, hoy } = locals;
	const anio = hoy.slice(0, 4);
	// Cada uno ve lo suyo: sin «Dinero» no se calcula nada de dinero
	const ver = (p: Permiso) => locals.permisos.includes(p);

	const [todasAlertas, restas, gastosAnio, { asientos }] = await Promise.all([
		cargarAlertas(db, { hoy, urgenteDias: locals.ajustes.urgenteDias, incluirOk: true }),
		!ver('vehiculos') ? [] : db
			.select({ r: s.restauraciones, vehiculo: s.vehiculos.alias })
			.from(s.restauraciones)
			.innerJoin(s.vehiculos, eq(s.restauraciones.vehiculoId, s.vehiculos.id))
			.where(inArray(s.restauraciones.estado, ['en_curso', 'pausada', 'planificada']))
			.orderBy(desc(s.restauraciones.fechaInicio)),
		!ver('dinero') ? [] : db
			.select({ fecha: s.movimientos.fecha, importe: s.movimientos.importeCent })
			.from(s.movimientos)
			.where(and(eq(s.movimientos.tipo, 'gasto'), gte(s.movimientos.fecha, `${anio}-01-01`), lte(s.movimientos.fecha, hoy), isNull(s.movimientos.cuadreSaldoCent))),
		ver('dinero') ? libros(locals) : { asientos: [] as Awaited<ReturnType<typeof libros>>['asientos'] }
	]);
	const alertas = ver('vehiculos') ? soloVisibles(locals.yo, todasAlertas, (a) => a.vehiculoId) : [];
	const [t, planes] = await Promise.all([estadoTaller(db, hoy, alertas), db.select().from(s.planesMantenimiento).where(eq(s.planesMantenimiento.activo, true))]);

	// Todo lo pendiente en una sola lista, de lo más urgente a lo menos
	const asuntos: Asunto[] = [];
	for (const a of alertas) {
		if (a.nivel === 'ok') continue;
		const pestana = a.tipo === 'vencimiento' ? 'papeles' : a.tipo === 'pendiente' ? 'historial' : 'mantenimiento';
		asuntos.push({
			clave: a.clave,
			nivel: a.nivel,
			titulo: a.titulo,
			contexto: a.tipo === 'pendiente' ? `${a.vehiculo} · ${a.detalle === 'Tras la mejora' ? 'tras la mejora' : 'avería'}` : a.vehiculo,
			cuando: a.tipo === 'vencimiento' && a.dias != null ? textoDias(a.dias) : a.tipo === 'pendiente' ? (a.nivel === 'urgente' ? 'urgente' : a.detalle === 'Tras la mejora' ? 'pendiente' : 'por reparar') : a.detalle,
			href: `/flota/${a.vehiculoId}?pestana=${pestana}`,
			orden: a.dias ?? 999
		});
	}
	// La reforma y los papeles sin fecha ni prisa van juntos en una línea: sueltos tapan lo de hoy
	const grupos = ([['reforma', 'De la reforma', 'cosas'], ['tramite', 'Papeles del local', 'trámites']] as const).map(([tipo, titulo, varios]) => ({
		tipo,
		titulo,
		varios,
		tareas: t.local.filter((x) => x.tipo === tipo && !x.fechaLimite && x.prioridad !== 'alta')
	})).filter((g) => ver('local') && g.tareas.length > 2);
	for (const g of grupos)
		asuntos.push({
			clave: `local:${g.tipo}`,
			nivel: 'normal',
			titulo: `${g.titulo}: ${g.tareas.length} ${g.varios}`,
			contexto: g.tareas.map((x) => x.titulo).join(', '),
			cuando: 'sin fecha',
			href: '/local',
			orden: 999
		});
	const agrupadas = new Set<number>(grupos.flatMap((g) => g.tareas.map((x) => x.id)));
	for (const tarea of ver('local') ? t.local.filter((x) => !agrupadas.has(x.id)) : []) {
		const dias = tarea.fechaLimite ? diasEntre(hoy, tarea.fechaLimite) : null;
		const nivel: Asunto['nivel'] = dias != null && dias < 0 ? 'vencido' : tarea.prioridad === 'alta' ? 'urgente' : dias != null && dias <= 14 ? 'pronto' : 'normal';
		asuntos.push({
			clave: `local:${tarea.id}`,
			nivel,
			titulo: tarea.titulo,
			contexto: tarea.zona ? `El local · ${tarea.zona}` : 'El local',
			cuando: dias != null ? (dias < 0 ? `venció ${textoDias(dias)}` : textoDias(dias)) : tarea.prioridad === 'alta' ? 'urgente' : 'sin fecha',
			href: `/local#tarea-${tarea.id}`,
			// Con pasos sin marcar no se tacha desde aquí: se abre la tarea
			tareaLocalId: tarea.pasos.every((p) => p.hecho) ? tarea.id : undefined,
			orden: dias ?? 999
		});
	}
	// Sesiones de taller recomendadas: juntar lo que toca con lo que vence pronto
	for (const se of sesionesRecomendadas(alertas, planes, hoy))
		asuntos.push({
			clave: `sesion:${se.vehiculoId}`,
			nivel: 'pronto',
			titulo: se.tocan.length ? `Sesión de taller: ${se.tocan.length + se.adelantar.length} revisiones juntas` : 'Revisión antes de la ITV',
			contexto: `${se.vehiculo} · ${[...se.tocan, ...se.adelantar].map((x) => x.titulo.split(' · ')[0]).join(' + ') || 'luces, neumáticos, frenos…'}`,
			cuando: textoDias(diasEntre(hoy, se.fecha)),
			href: `/flota/${se.vehiculoId}?pestana=mantenimiento#sesion`,
			orden: diasEntre(hoy, se.fecha)
		});
	// De la compra: lo de sus vehículos y del taller; lo de las tareas del local, solo con «El local»
	t.listaCompra = t.listaCompra.filter((c) => (c.vehiculoId == null || !locals.yo?.vehiculos || locals.yo.vehiculos.includes(c.vehiculoId)) && (!c.local || ver('local')));
	if (ver('inventario') && t.listaCompra.length)
		asuntos.push({
			clave: 'compras',
			nivel: 'normal',
			titulo: `Comprar ${t.listaCompra.length} ${t.listaCompra.length === 1 ? 'cosa' : 'cosas'}`,
			contexto: t.listaCompra.slice(0, 3).map((c) => c.texto).join(', ') + (t.listaCompra.length > 3 ? '…' : ''),
			cuando: '',
			href: '/compras',
			orden: 1000
		});
	if (ver('inventario') && t.fueraDeSitio)
		asuntos.push({
			clave: 'herramientas',
			nivel: 'pronto',
			titulo: `${t.fueraDeSitio} ${t.fueraDeSitio === 1 ? 'herramienta sin localizar' : 'herramientas sin localizar'}`,
			contexto: 'Inventario',
			cuando: '',
			href: '/inventario',
			orden: 1000
		});
	if (ver('inventario')) {
		const [articulos, controles, faenas, enPaso, vehiculos] = await Promise.all([
			db.select().from(s.articulos).where(and(ne(s.articulos.estado, 'baja'), or(isNotNull(s.articulos.controlMeses), isNotNull(s.articulos.caducidad)))),
			db.select().from(s.controles),
			db.select().from(s.faenas).where(isNull(s.faenas.cerrada)),
			db.select().from(s.articulos).where(and(ne(s.articulos.estado, 'baja'), isNotNull(s.articulos.paso))),
			db.select({ id: s.vehiculos.id, alias: s.vehiculos.alias }).from(s.vehiculos)
		]);
		// Lo que nunca se ha comprobado no molesta aquí: se ve en Control
		const comprobar = articulos.filter((a) => ['vencido', 'no_apta'].includes(estadoControl(a, controles, hoy)?.nivel ?? ''));
		if (comprobar.length)
			asuntos.push({ clave: 'controles', nivel: 'urgente', titulo: comprobar.length === 1 ? `Comprobar ${comprobar[0].nombre}` : `Comprobar ${comprobar.length} herramientas de medida`, contexto: 'Inventario · control', cuando: '', href: '/inventario/control', orden: 1000 });
		for (const a of articulos) {
			const dias = a.caducidad ? diasEntre(hoy, a.caducidad) : null;
			if (dias == null || dias > 30) continue;
			asuntos.push({ clave: `caduca:${a.id}`, nivel: dias < 0 ? 'vencido' : 'pronto', titulo: `${dias < 0 ? 'Caducado' : 'Caduca'}: ${a.nombre}`, contexto: 'Inventario', cuando: textoDias(dias), href: '/inventario/control', orden: dias });
		}
		for (const { a, dias } of dePaso(enPaso.filter(sinTrabajo(faenas)).map((a) => ({ ...a, cantidad: 1 })), hoy)) {
			if (dias == null || dias > 7) continue;
			asuntos.push({ clave: `paso:${a.id}`, nivel: dias < 0 ? 'vencido' : 'pronto', titulo: a.nombre, contexto: a.paso === 'montar' ? 'Sin montar' : a.paso === 'devolver' ? 'Por devolver' : 'De casa, se tiene que ir', cuando: textoDias(dias), href: '/inventario/paso', orden: dias });
		}
		for (const f of soloVisibles(locals.yo, faenas, (x) => x.vehiculoId)) {
			const fuera = sinVolver(f.lineas).length;
			const dias = f.fecha ? diasEntre(hoy, f.fecha) : null;
			// Con día puesto y lejos, ya está en la agenda: aquí solo cuando se acerca
			if (!fuera && !f.noArrancar && !f.falta && dias != null && dias > 14) continue;
			const faltan = faltanEnFaena(f.lineas);
			asuntos.push({
				clave: `faena:${f.id}`,
				nivel: dias != null && dias < 0 ? 'vencido' : f.noArrancar ? 'urgente' : fuera || (dias != null && dias <= 7) ? 'pronto' : 'normal',
				titulo: [f.titulo, vehiculos.find((v) => v.id === f.vehiculoId)?.alias].filter(Boolean).join(' · '),
				contexto: f.noArrancar ? `No arrancar: hay algo sin apretar${f.falta ? ` · ${f.falta}` : ''}` : f.falta ? `A medias · ${f.falta}` : fuera ? `Faena abierta · ${fuera} ${fuera === 1 ? 'herramienta fuera' : 'herramientas fuera'} de su sitio` : faltan ? `Trabajo planeado · ${faltan === 1 ? 'falta 1 cosa' : `faltan ${faltan} cosas`}` : 'Trabajo planeado · todo listo',
				cuando: dias != null ? textoDias(dias) : '',
				href: `/faenas/${f.id}`,
				orden: dias ?? 999
			});
		}
	}
	asuntos.sort((a, b) => PESO[a.nivel] - PESO[b.nivel] || a.orden - b.orden);

	// El próximo papel que vence, aunque falte mucho (si no está ya en la lista)
	const prox = alertas.filter((a) => a.tipo === 'vencimiento' && a.dias != null && a.dias >= 0).sort((a, b) => a.dias! - b.dias!)[0];
	const proximoTramite = prox && prox.nivel === 'ok' ? { titulo: prox.titulo, vehiculo: prox.vehiculo, cuando: textoDias(prox.dias!), detalle: prox.detalle, href: `/flota/${prox.vehiculoId}?pestana=papeles` } : null;

	// Dinero: lo que hay y lo que va de gasto
	const saldo = (pref: string) => asientos.filter((a) => a.fecha <= hoy).reduce((tot, a) => tot + a.apuntes.filter((p) => p.cuenta.startsWith(pref)).reduce((x, p) => x + p.debe - p.haber, 0), 0);
	const dinero = !ver('dinero') ? null : {
		disponible: saldo('57'),
		diasCuadre: locals.ajustes.ultimoCuadre ? diasEntre(locals.ajustes.ultimoCuadre, hoy) : null,
		gastoMes: gastosAnio.filter((g) => g.fecha.startsWith(hoy.slice(0, 7))).reduce((tot, g) => tot + g.importe, 0),
		gastoAnio: gastosAnio.reduce((tot, g) => tot + g.importe, 0)
	};

	// La puesta a cero del local, mientras quede alguna zona (sin muebles en el plano aún no hay nada que poner en orden)
	const puesta = ver('local') ? await cargarPuesta(locals) : null;
	const siguiente = puesta?.plano.muebles.length ? puesta.resumen.siguiente : null;

	const obrasVisibles = soloVisibles(locals.yo, restas, (x) => x.r.vehiculoId);
	const avances = await avanceRestauraciones(db, obrasVisibles.map((x) => x.r.id));
	return {
		asuntos,
		proximoTramite,
		dinero,
		puesta: siguiente && puesta ? { hechas: puesta.resumen.hechas, total: puesta.resumen.total, codigo: siguiente.zona.codigo, zona: siguiente.zona.nombre, empezada: siguiente.empezada } : null,
		obras: obrasVisibles.map((x) => {
			const a = avances.get(x.r.id);
			return { id: x.r.id, nombre: x.r.nombre, estado: x.r.estado, vehiculo: x.vehiculo, avance: a && a.total ? a.hechas / a.total : 0 };
		})
	};
};
