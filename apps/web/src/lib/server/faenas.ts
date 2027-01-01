// Preparar una faena: de los procedimientos y revisiones elegidos sale qué sacar, de dónde y qué falta;
// al cerrarla, que todo haya vuelto y lo gastado se descuente.
import {
	adivinarTipo,
	analizarMejora,
	cargarAlertas,
	claveEquivalencia,
	expandirIncluidos,
	lineasDePares,
	lineasDeRecambios,
	piezasDeTareas,
	piezasDeTitulo,
	resolverHerramienta,
	sinVolver,
	type LineaFaena
} from '@novaz/core';
import * as s from '@novaz/core/schema';
import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { aplicarMejora, cerrarPendiente, guardarEntrada } from './acciones';
import { ErrorFormulario, leer } from './form';
import { cargarInventario } from './inventario';
import { esAjeno, soloVisibles, veVehiculo } from './usuarios';

type Locals = App.Locals;

const conVehiculos = (locals: Locals) => locals.permisos.includes('vehiculos');

/** Las faenas que puede ver (las de vehículos privados de otros, no). */
export async function cargarFaenas(locals: Locals) {
	const [abiertas, cerradas] = await Promise.all([
		locals.db.select().from(s.faenas).where(isNull(s.faenas.cerrada)).orderBy(desc(s.faenas.id)),
		locals.db.select().from(s.faenas).where(isNotNull(s.faenas.cerrada)).orderBy(desc(s.faenas.cerrada), desc(s.faenas.id)).limit(15)
	]);
	return { abiertas: soloVisibles(locals.yo, abiertas, (f) => f.vehiculoId), cerradas: soloVisibles(locals.yo, cerradas, (f) => f.vehiculoId) };
}

/** Qué se puede preparar: por vehículo, sus procedimientos y sus revisiones (las que tocan, primero). */
export async function opcionesFaena(locals: Locals) {
	if (!conVehiculos(locals)) return [];
	const { db, hoy } = locals;
	const [vehiculos, procs, alertas, estados, pendientes] = await Promise.all([
		db.select({ id: s.vehiculos.id, alias: s.vehiculos.alias, estadoId: s.vehiculos.estadoId }).from(s.vehiculos).orderBy(asc(s.vehiculos.alias)),
		db.select({ id: s.procedimientos.id, vehiculoId: s.procedimientos.vehiculoId, titulo: s.procedimientos.titulo, tiempoMin: s.procedimientos.tiempoMin, herramientas: s.procedimientos.herramientas }).from(s.procedimientos).orderBy(asc(s.procedimientos.titulo)),
		cargarAlertas(db, { hoy, urgenteDias: locals.ajustes.urgenteDias, incluirOk: true }),
		db.select({ id: s.estados.id, final: s.estados.final }).from(s.estados),
		db.select({ id: s.pendientes.id, vehiculoId: s.pendientes.vehiculoId, titulo: s.pendientes.titulo, tipo: s.pendientes.tipo }).from(s.pendientes).where(eq(s.pendientes.estado, 'pendiente')).orderBy(asc(s.pendientes.tipo), asc(s.pendientes.fechaDetectado))
	]);
	const finales = new Set(estados.filter((e) => e.final).map((e) => e.id));
	const PESO: Record<string, number> = { vencido: 0, urgente: 1, pronto: 2, ok: 3 };
	return soloVisibles(locals.yo, vehiculos, (v) => v.id)
		.filter((v) => !finales.has(v.estadoId ?? -1))
		.map((v) => ({
			id: v.id,
			alias: v.alias,
			pendientes: pendientes.filter((p) => p.vehiculoId === v.id).map(({ id, titulo, tipo }) => ({ id, titulo, tipo })),
			// Sin herramientas apuntadas no hay nada que preparar
			procedimientos: procs.filter((p) => p.vehiculoId === v.id && p.herramientas.length).map((p) => ({ id: p.id, titulo: p.titulo, tiempoMin: p.tiempoMin })),
			revisiones: alertas
				.filter((a) => a.tipo === 'mantenimiento' && a.planId != null && a.vehiculoId === v.id)
				.sort((a, b) => PESO[a.nivel] - PESO[b.nivel])
				.map((a) => ({ planId: a.planId!, titulo: a.titulo, detalle: a.detalle, nivel: a.nivel }))
		}));
}

async function equivalenciasDe(db: Locals['db']) {
	return new Map((await db.select().from(s.equivalencias)).map((e) => [e.clave, e.articuloId]));
}

const linea = (o: Partial<LineaFaena> & Pick<LineaFaena, 'clase' | 'texto'>): LineaFaena => ({ articuloId: null, detalle: null, sacada: false, vuelta: false, ...o });

export async function crearFaena(locals: Locals, fd: FormData): Promise<number> {
	const { db } = locals;
	const f = leer(fd);
	const vehiculoId = conVehiculos(locals) ? f.idOpcional('vehiculoId') : null;
	if (vehiculoId && !veVehiculo(locals.yo, vehiculoId)) throw new ErrorFormulario('Ese vehículo no es tuyo');
	const ids = (k: string) => [...new Set(f.lista(k).map(Number).filter(Number.isInteger))];
	const [procs, planes, ficha, articulos, equivalencias, pendientes, compras] = await Promise.all([
		vehiculoId && ids('procIds').length ? db.select().from(s.procedimientos).where(and(eq(s.procedimientos.vehiculoId, vehiculoId), inArray(s.procedimientos.id, ids('procIds')))) : [],
		vehiculoId && ids('planIds').length ? db.select().from(s.planesMantenimiento) : [],
		vehiculoId ? db.select({ clave: s.datosTecnicos.clave, valor: s.datosTecnicos.valor }).from(s.datosTecnicos).where(eq(s.datosTecnicos.vehiculoId, vehiculoId)) : [],
		cargarInventario(db),
		equivalenciasDe(db),
		vehiculoId && ids('pendIds').length ? db.select().from(s.pendientes).where(and(eq(s.pendientes.vehiculoId, vehiculoId), eq(s.pendientes.estado, 'pendiente'), inArray(s.pendientes.id, ids('pendIds')))) : [],
		vehiculoId && ids('pendIds').length ? db.select().from(s.listaCompra).where(and(inArray(s.listaCompra.pendienteId, ids('pendIds')), eq(s.listaCompra.comprado, false))) : []
	]);
	const fecha = f.fecha('fecha');
	if (fecha && fecha < locals.hoy) throw new ErrorFormulario('Ese día ya ha pasado');
	const planIds = ids('planIds').filter((id) => planes.some((p) => p.id === id));
	// Hacer la I3 es hacer también la I2 y la I1
	const conIncluidos = new Set(expandirIncluidos(planIds, planes));
	const extras = (f.texto('extras') ?? '')
		.split(/\n|;|,(?!\d)/)
		.map((x) => x.trim())
		.filter(Boolean)
		.slice(0, 60);
	if (!procs.length && !planIds.length && !pendientes.length && !extras.length) throw new ErrorFormulario('Elige qué vas a hacer o escribe lo que necesitas');

	const pares = lineasDePares(procs.flatMap((p) => p.pasos), articulos);
	const lineas: LineaFaena[] = [];
	const pedidas = [...procs.flatMap((p) => p.herramientas.map((texto) => ({ texto, para: p.titulo }))), ...extras.filter((x) => adivinarTipo(x) === 'herramienta' || /\bllaves?\b/i.test(x)).map((texto) => ({ texto, para: null }))];
	for (const { texto, para } of pedidas) {
		if (/dinamom/i.test(texto) && pares.some((p) => p.articuloId)) continue; // ya sale cuál, por sus pares
		const r = resolverHerramienta(texto, articulos, equivalencias);
		const ya = lineas.find((l) => (r.articulo ? l.articuloId === r.articulo.id : claveEquivalencia(l.texto) === claveEquivalencia(texto)));
		if (ya) {
			const usos = new Set([...(ya.detalle ?? '').split(' · ').filter(Boolean), ...(r.articulo ? [texto] : [])]);
			ya.detalle = [...usos].join(' · ') || null;
			continue;
		}
		lineas.push(linea({ clase: 'herramienta', texto, articuloId: r.articulo?.id ?? null, detalle: r.articulo ? texto : para, ...(r.como === 'ignorar' ? { aMano: true } : {}) }));
	}
	const piezas = [
		...procs.flatMap((p) => piezasDeTitulo(p.titulo)),
		...piezasDeTareas(planes.filter((p) => conIncluidos.has(p.id)).flatMap((p) => p.tareas)),
		...extras.filter((x) => adivinarTipo(x) !== 'herramienta' && !/\bllaves?\b/i.test(x))
	];
	const recambios = lineasDeRecambios(piezas, vehiculoId ?? 0, articulos, Object.fromEntries(ficha.map((d) => [d.clave, d.valor]))).map(({ tengo: _t, falta: _f, ...l }) => l);

	// De cada avería, lo que ya está comprado (y dónde) y lo que falta por comprar
	const pendIds = pendientes.map((p) => p.id);
	const delArreglo = [
		...articulos
			.filter((a) => a.pendienteId && pendIds.includes(a.pendienteId) && a.cantidad > 0 && a.estado !== 'baja')
			.map((a) => linea({ clase: 'recambio', texto: a.nombre, articuloId: a.id, necesita: a.cantidad, unidad: a.unidad })),
		...compras.map((c) => linea({ clase: 'recambio', texto: c.texto, articuloId: c.articuloId, necesita: c.cantidad ?? 1, unidad: c.unidad }))
	];

	const titulos = [...pendientes.map((p) => p.titulo), ...procs.map((p) => p.titulo), ...planes.filter((p) => planIds.includes(p.id)).map((p) => (p.codigo ? `${p.codigo} · ${p.nombre}` : p.nombre))];
	const titulo = f.texto('titulo') ?? (titulos.length ? titulos.slice(0, 2).join(' + ') + (titulos.length > 2 ? ` y ${titulos.length - 2} más` : '') : extras.slice(0, 2).join(', '));
	const [n] = await db
		.insert(s.faenas)
		.values({ titulo: titulo.slice(0, 120), vehiculoId, procedimientoIds: procs.map((p) => p.id), planIds, pendienteIds: pendIds, fecha, lineas: [...lineas, ...pares, ...delArreglo, ...recambios.filter((r) => !delArreglo.some((d) => d.articuloId != null && d.articuloId === r.articuloId))] })
		.returning({ id: s.faenas.id });
	if (fecha) await piezasAlDia(locals, pendIds, fecha);
	return n.id;
}

/** Las piezas que esperan a un trabajo esperan hasta el día que se hace. */
async function piezasAlDia(locals: Locals, pendIds: number[], fecha: string) {
	if (pendIds.length) await locals.db.update(s.articulos).set({ hasta: fecha }).where(and(inArray(s.articulos.pendienteId, pendIds), eq(s.articulos.paso, 'montar')));
}

/** Cambia (o quita) el día que se va a hacer. */
export async function ponerDia(locals: Locals, id: number, fecha: string | null) {
	const f = await faenaAbierta(locals, id);
	if (fecha && fecha < locals.hoy) throw new ErrorFormulario('Ese día ya ha pasado');
	await locals.db.update(s.faenas).set({ fecha }).where(eq(s.faenas.id, id));
	if (fecha) await piezasAlDia(locals, f.pendienteIds, fecha);
}

/** Se queda a medias: por dónde seguir y si no se puede arrancar. */
export async function dejarAMedias(locals: Locals, id: number, falta: string | null, noArrancar: boolean) {
	await faenaAbierta(locals, id);
	await locals.db.update(s.faenas).set({ falta: falta?.slice(0, 200) ?? null, noArrancar }).where(eq(s.faenas.id, id));
}

/** La faena abierta que se va a tocar (o un error claro). */
export async function faenaAbierta(locals: Locals, id: number) {
	const f = await locals.db.select().from(s.faenas).where(eq(s.faenas.id, id)).get();
	if (!f || (f.vehiculoId && !veVehiculo(locals.yo, f.vehiculoId))) throw new ErrorFormulario('Esa faena ya no existe');
	if (f.cerrada) throw new ErrorFormulario('Esa faena ya está cerrada');
	return f;
}

const enLinea = (f: s.Faena, i: number) => {
	const l = f.lineas[i];
	if (!l) throw new ErrorFormulario('Eso ya no está en la faena');
	return l;
};

/** Marca una línea sin reescribir las demás (dos toques seguidos no se pisan). */
export async function marcarLinea(locals: Locals, id: number, i: number, campo: 'sacada' | 'vuelta', valor: boolean) {
	enLinea(await faenaAbierta(locals, id), i);
	const v = valor ? 'true' : 'false';
	// Si no salió, no puede haber vuelto; y si vuelve es que salió
	const otro = campo === 'sacada' ? (valor ? null : 'vuelta') : valor ? 'sacada' : null;
	await locals.db
		.update(s.faenas)
		.set({
			lineas: otro
				? sql`json_set(${s.faenas.lineas}, ${`$[${i}].${campo}`}, json(${v}), ${`$[${i}].${otro}`}, json(${v}))`
				: sql`json_set(${s.faenas.lineas}, ${`$[${i}].${campo}`}, json(${v}))`
		})
		.where(eq(s.faenas.id, id));
}

/** Todo sacado o todo devuelto de una vez. */
export async function marcarTodas(locals: Locals, id: number, campo: 'sacada' | 'vuelta') {
	const f = await faenaAbierta(locals, id);
	const lineas = f.lineas.map((l) => (campo === 'sacada' ? { ...l, sacada: l.sacada || l.articuloId != null } : { ...l, vuelta: l.sacada && l.clase !== 'recambio' }));
	await locals.db.update(s.faenas).set({ lineas }).where(eq(s.faenas.id, id));
}

/** «Con esto lo hago» / «va a mano»: se cambia en la faena y se recuerda para las siguientes. */
export async function resolverLinea(locals: Locals, id: number, i: number, articuloId: number | null) {
	const f = await faenaAbierta(locals, id);
	const l = enLinea(f, i);
	const pedido = l.clase === 'herramienta' && l.articuloId ? (l.detalle?.split(' · ')[0] ?? l.texto) : l.texto;
	if (articuloId && !(await locals.db.select({ id: s.articulos.id }).from(s.articulos).where(eq(s.articulos.id, articuloId)).get())) throw new ErrorFormulario('Eso ya no está en el inventario');
	const { aMano: _, ...resto } = l;
	const nueva: LineaFaena = articuloId ? { ...resto, articuloId, detalle: l.clase === 'herramienta' ? pedido : l.detalle } : { ...resto, texto: pedido, articuloId: null, aMano: true };
	await locals.db.update(s.faenas).set({ lineas: f.lineas.map((x, k) => (k === i ? nueva : x)) }).where(eq(s.faenas.id, id));
	if (l.clase === 'herramienta')
		await locals.db.insert(s.equivalencias).values({ clave: claveEquivalencia(pedido), articuloId }).onConflictDoUpdate({ target: s.equivalencias.clave, set: { articuloId } });
}

export async function anadirLinea(locals: Locals, id: number, articuloId: number) {
	const f = await faenaAbierta(locals, id);
	const a = await locals.db.select().from(s.articulos).where(eq(s.articulos.id, articuloId)).get();
	if (!a) throw new ErrorFormulario('Eso ya no está en el inventario');
	if (f.lineas.some((l) => l.articuloId === articuloId)) throw new ErrorFormulario('Ya está en la faena');
	const nueva = linea({ clase: a.tipo === 'herramienta' ? 'herramienta' : 'recambio', texto: a.nombre, articuloId, sacada: true, ...(a.tipo === 'herramienta' ? {} : { necesita: 1, unidad: a.unidad }) });
	await locals.db.update(s.faenas).set({ lineas: [...f.lineas, nueva] }).where(eq(s.faenas.id, id));
}

export async function quitarLinea(locals: Locals, id: number, i: number) {
	const f = await faenaAbierta(locals, id);
	enLinea(f, i);
	await locals.db.update(s.faenas).set({ lineas: f.lineas.filter((_, k) => k !== i) }).where(eq(s.faenas.id, id));
}

/** Lo que falta, a la lista de la compra (sin repetir lo que ya esté apuntado). */
export async function comprarLinea(locals: Locals, id: number, i: number) {
	const f = await faenaAbierta(locals, id);
	const l = enLinea(f, i);
	const texto = l.clase === 'recambio' && l.detalle && !l.texto.includes(l.detalle) ? `${l.texto} (${l.detalle})` : l.texto;
	const ya = await locals.db.select({ id: s.listaCompra.id }).from(s.listaCompra).where(and(eq(s.listaCompra.texto, texto), eq(s.listaCompra.comprado, false))).get();
	if (ya) return 'Ya estaba en la lista de la compra';
	await locals.db.insert(s.listaCompra).values({ texto, cantidad: l.necesita ?? null, unidad: l.unidad ?? null, articuloId: l.articuloId, vehiculoId: l.clase === 'recambio' ? f.vehiculoId : null });
	return 'Apuntado en la lista de la compra';
}

/**
 * Cierra la faena. Nada de lo que salió puede quedar sin aclarar: o ha vuelto o pasa a «no la encuentro».
 * Lo gastado se descuenta y, si se quiere, queda apuntado en el historial del vehículo.
 */
export async function cerrarFaena(locals: Locals, id: number, fd: FormData) {
	const { db, hoy } = locals;
	const f = leer(fd);
	const faena = await faenaAbierta(locals, id);
	if (faena.noArrancar) throw new ErrorFormulario('Hay algo sin apretar: quita el aviso de «no arrancar» cuando esté apretado');
	const perdidas = new Set(f.lista('perdidas').map(Number).filter(Number.isInteger));
	const pendientes = sinVolver(faena.lineas).filter((l) => !perdidas.has(l.articuloId!));
	if (pendientes.length) throw new ErrorFormulario(`Falta por devolver: ${pendientes.map((l) => l.texto).join(', ')}`);

	const gastado = faena.lineas.flatMap((l, i) => {
		const cantidad = l.clase === 'recambio' && l.articuloId ? f.decimal(`uso_${i}`) : null;
		return cantidad && cantidad > 0 ? [{ articuloId: l.articuloId!, cantidad }] : [];
	});
	const alHistorial = f.bool('historial') && faena.vehiculoId != null && conVehiculos(locals) && !esAjeno(locals.yo, faena.vehiculoId);
	if (alHistorial) {
		const e = new FormData();
		e.set('titulo', faena.titulo);
		const hechos = faena.pendienteIds.length
			? await db.select().from(s.pendientes).where(and(inArray(s.pendientes.id, faena.pendienteIds), eq(s.pendientes.vehiculoId, faena.vehiculoId!), eq(s.pendientes.estado, 'pendiente')))
			: [];
		const marcados = hechos.filter((p) => f.lista('pendIds').includes(String(p.id)));
		// Arreglar algo pesa más que la revisión que se hizo de paso
		e.set('clase', marcados.some((p) => p.tipo === 'averia') ? 'reparacion' : marcados.length && !faena.planIds.length ? 'mejora' : 'mantenimiento');
		e.set('fecha', hoy);
		const km = f.texto('km');
		if (km) e.set('km', km);
		const notas = f.texto('notas');
		if (notas) e.set('texto', notas);
		if (gastado.length) e.set('materiales', JSON.stringify(gastado));
		for (const p of faena.planIds) if (f.lista('planIds').includes(String(p))) e.append('planIds', String(p));
		const { entradaId } = await guardarEntrada(locals, faena.vehiculoId!, e);
		// Lo gastado ya se ha dicho arriba: lo que no, sobra y se queda de repuesto
		const veh = marcados.some((p) => p.tipo === 'mejora') ? await db.select().from(s.vehiculos).where(eq(s.vehiculos.id, faena.vehiculoId!)).get() : null;
		for (const p of marcados) {
			// Lo que trae una mejora (revisar el apriete a los 50 km, alinear…); la medida de la ficha solo se cambia desde la ficha
			if (p.tipo === 'mejora' && veh) {
				const { revisiones, tareas } = analizarMejora(`${p.titulo} ${p.detalle ?? ''}`, veh);
				await aplicarMejora(locals, veh.id, p.titulo, entradaId, JSON.stringify({ revisiones, tareas }));
			}
			await cerrarPendiente(locals, p.id, entradaId, { gastarPiezas: false });
		}
	} else if (gastado.length)
		await db.insert(s.stock).values(gastado.map((g) => ({ articuloId: g.articuloId, fecha: hoy, cantidad: -g.cantidad, motivo: 'uso' as const, notas: faena.titulo })));

	const lista = [...perdidas].filter((x) => faena.lineas.some((l) => l.articuloId === x));
	if (lista.length) await db.update(s.articulos).set({ estado: 'perdida' }).where(inArray(s.articulos.id, lista));
	await db.update(s.faenas).set({ cerrada: hoy }).where(eq(s.faenas.id, id));
	return { perdidas: lista.length, alHistorial };
}
