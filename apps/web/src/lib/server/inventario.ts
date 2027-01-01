import { articuloExistente, conceptoCompra, describirCompra, enTandas, existencias, limpiarMedidas, proponerMedidas, separarPrecio, tipoPrincipal, type CosaDictada, type SitioCompra } from '@novaz/core';
import * as s from '@novaz/core/schema';
import { ESTADOS_HERRAMIENTA, TIPOS_ARTICULO, type EstadoHerramienta, type TipoArticulo } from '@novaz/core/schema';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { guardarMovimiento } from './acciones';
import { ErrorFormulario, leer } from './form';
import { resolverSitio, sitioDeFormulario } from './ubicaciones';
import { veVehiculo } from './usuarios';

type Locals = App.Locals;

/** Artículos con su cantidad actual y su foto. */
export async function cargarInventario(db: Locals['db']) {
	const [articulos, movs, fotos] = await Promise.all([
		db.select().from(s.articulos).orderBy(asc(s.articulos.nombre)),
		db.select({ articuloId: s.stock.articuloId, cantidad: s.stock.cantidad }).from(s.stock),
		db
			.select({ entidadId: s.adjuntos.entidadId, clave: s.adjuntos.clave, mime: s.adjuntos.mime })
			.from(s.adjuntos)
			.where(eq(s.adjuntos.entidad, 'articulo'))
			.orderBy(asc(s.adjuntos.id))
	]);
	const cant = existencias(movs);
	// Portada: la primera foto del artículo
	const portada = new Map<number, string>();
	for (const f of fotos) if (f.mime.startsWith('image/') && !portada.has(f.entidadId)) portada.set(f.entidadId, f.clave);
	return articulos.map((a) => ({ ...a, cantidad: cant.get(a.id) ?? 0, portada: portada.get(a.id) ?? null }));
}
export type ArticuloInventario = Awaited<ReturnType<typeof cargarInventario>>[number];

function leerMedidas(json: string | null) {
	try {
		return limpiarMedidas(JSON.parse(json ?? '[]'));
	} catch {
		throw new ErrorFormulario('Las medidas no se entienden');
	}
}

export async function guardarArticulo(locals: Locals, fd: FormData) {
	const f = leer(fd);
	const id = f.idOpcional('id');
	const tipo = f.texto('tipo') as TipoArticulo;
	const estado = f.texto('estado') as EstadoHerramienta;
	const valores = {
		tipo: TIPOS_ARTICULO.includes(tipo) ? tipo : 'herramienta',
		nombre: f.obligatorio('nombre', 'nombre'),
		marca: f.texto('marca'),
		referencia: f.texto('referencia'),
		categoria: f.texto('categoria'),
		ubicacion: f.texto('ubicacion'),
		unidad: f.texto('unidad') ?? 'ud',
		stockMinimo: f.decimal('stockMinimo'),
		estado: ESTADOS_HERRAMIENTA.includes(estado) ? estado : 'ok',
		prestadaA: estado === 'prestada' ? f.texto('prestadaA') : null,
		valorCent: f.euros('valor'),
		fechaCompra: f.fecha('fechaCompra'),
		proveedor: f.texto('proveedor'),
		numeroSerie: f.texto('numeroSerie'),
		vehiculoIds: f.lista('vehiculoIds').map(Number).filter(Number.isInteger),
		notas: f.texto('notas'),
		...(fd.has('medidas') ? { medidas: leerMedidas(f.texto('medidas')) } : {}),
		...(fd.has('alias') ? { alias: f.texto('alias') } : {}),
		...(fd.has('controlMeses') ? { controlMeses: Math.max(f.entero('controlMeses') ?? 0, 0) || null } : {}),
		...(fd.has('caducidad') ? { caducidad: f.fecha('caducidad') } : {}),
		...(fd.has('muebleId') || fd.has('zonaId') ? await sitioDeFormulario(locals.db, fd) : {})
	};
	if (id) {
		await locals.db.update(s.articulos).set(valores).where(eq(s.articulos.id, id));
		return id;
	}
	const [a] = await locals.db.insert(s.articulos).values(valores).returning({ id: s.articulos.id });
	const inicial = f.decimal('cantidadInicial') ?? (valores.tipo === 'herramienta' ? 1 : 0);
	if (inicial) await locals.db.insert(s.stock).values({ articuloId: a.id, fecha: valores.fechaCompra ?? locals.hoy, cantidad: inicial, motivo: 'alta' });
	return a.id;
}

/** Compra (suma y, si hay importe, apunta el gasto), uso (resta) o ajuste (deja la cantidad exacta). */
export async function registrarStock(locals: Locals, fd: FormData, cantidadActual: (id: number) => Promise<number>) {
	const f = leer(fd);
	const articuloId = f.id('articuloId');
	const a = await locals.db.select().from(s.articulos).where(eq(s.articulos.id, articuloId)).get();
	if (!a) throw new ErrorFormulario('Artículo no encontrado');
	const motivo = f.texto('motivo');
	const fecha = f.fecha('fecha') ?? locals.hoy;
	let cantidad = f.decimal('cantidad');
	if (cantidad == null) throw new ErrorFormulario('Indica la cantidad');

	if (motivo === 'ajuste') {
		const delta = cantidad - (await cantidadActual(articuloId));
		if (!delta) return null;
		await locals.db.insert(s.stock).values({ articuloId, fecha, cantidad: delta, motivo: 'ajuste', notas: f.texto('notas') ?? 'Recuento' });
		return null;
	}
	cantidad = Math.abs(cantidad);
	if (motivo === 'uso') {
		await locals.db.insert(s.stock).values({ articuloId, fecha, cantidad: -cantidad, motivo: 'uso', entradaId: f.idOpcional('entradaId'), notas: f.texto('notas') });
		return null;
	}
	// Compra: el gasto va a la categoría que toque según el tipo de artículo
	let movimientoId: number | null = null;
	const importe = f.euros('importe');
	// El gasto de la compra solo lo apunta quien tiene permiso de «Dinero» (el stock sube igual)
	if (importe && locals.permisos.includes('dinero')) {
		const cat = await categoriaDeTipo(locals.db, a.tipo);
		const datos = new FormData();
		datos.set('tipo', 'gasto');
		datos.set('importe', (importe / 100).toFixed(2).replace('.', ','));
		datos.set('fecha', fecha);
		datos.set('concepto', `${a.nombre}${cantidad !== 1 ? ` × ${cantidad.toLocaleString('es-ES')} ${a.unidad}` : ''}`);
		if (cat) datos.set('categoriaId', String(cat.id));
		const proveedor = f.texto('proveedor') ?? a.proveedor;
		if (proveedor) datos.set('proveedor', proveedor);
		const pago = f.texto('pago');
		if (pago) datos.set('pago', pago);
		const notas = f.texto('notas');
		if (notas) datos.set('notas', notas);
		movimientoId = await guardarMovimiento(locals, datos, { vehiculoId: a.vehiculoIds.length === 1 ? a.vehiculoIds[0] : null });
		// Guarda el último precio unitario
		await locals.db.update(s.articulos).set({ valorCent: Math.round(importe / cantidad), fechaCompra: fecha }).where(eq(s.articulos.id, articuloId));
	}
	await locals.db.insert(s.stock).values({ articuloId, fecha, cantidad, motivo: 'compra', movimientoId, notas: f.texto('notas') });
	return movimientoId;
}

/** La categoría de gasto que le toca a cada tipo de artículo. */
async function categoriaDeTipo(db: Locals['db'], tipo: TipoArticulo) {
	const cats = await db.select().from(s.categorias).where(eq(s.categorias.tipo, 'gasto'));
	const buscar = tipo === 'herramienta' ? /herramienta/i : tipo === 'recambio' ? /recambio/i : /consumible/i;
	return cats.find((c) => buscar.test(c.nombre)) ?? null;
}

interface CosaComprada {
	nombre: string;
	cantidad: number;
	importeCent: number | null;
	tipo: TipoArticulo;
	marca: string | null;
	categoria: string | null;
	/** Ya la hay: se le suma. */
	articuloId: number | null;
	/** Cuándo caduca (siliconas, líquido de frenos…). */
	caducidad: string | null;
	/** Falso: solo cuenta para el gasto. */
	guardar: boolean;
	/** Con `articuloId`: es la misma que ya está, no otra más. Se le pone el precio y no suma. */
	yaContada: boolean;
	sitio: { muebleId: number | null; nivel: number | null; zonaId: number | null; contenedorId: number | null } | null;
}

const entero = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : null);
const cadena = (v: unknown, max = 120) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

function leerCosas(json: string | null): CosaComprada[] {
	let crudo: unknown;
	try {
		crudo = JSON.parse(json ?? '[]');
	} catch {
		throw new ErrorFormulario('La lista no se entiende');
	}
	return (Array.isArray(crudo) ? crudo : []).slice(0, 60).map((o) => {
		const nombre = cadena(o?.nombre);
		if (!nombre) throw new ErrorFormulario('Falta decir qué has comprado');
		const cantidad = Number(o.cantidad);
		if (!Number.isFinite(cantidad) || cantidad <= 0) throw new ErrorFormulario(`${nombre}: la cantidad no vale`);
		const st = o.sitio;
		return {
			nombre,
			cantidad: Math.min(cantidad, 99999),
			importeCent: entero(o.importeCent) || null,
			tipo: TIPOS_ARTICULO.includes(o.tipo) ? o.tipo : 'herramienta',
			marca: cadena(o.marca, 60),
			categoria: cadena(o.categoria, 60),
			articuloId: entero(o.articuloId),
			caducidad: /^\d{4}-\d{2}-\d{2}$/.test(o.caducidad) ? o.caducidad : null,
			guardar: o.guardar !== false,
			yaContada: o.yaContada === true,
			sitio: st ? { muebleId: entero(st.muebleId), nivel: entero(st.nivel), zonaId: entero(st.zonaId), contenedorId: entero(st.contenedorId) } : null
		};
	});
}

/**
 * «He comprado algo», de una vez: un solo gasto por el total y cada cosa al inventario en su sitio (o sumada a la que ya había).
 * Sin importe (o sin permiso de «Dinero») solo se apunta el inventario.
 * `gastoId`: el gasto ya estaba apuntado, no se crea otro. `soloGasto`: nada va al inventario.
 */
export async function registrarCompra(locals: Locals, fd: FormData, { gastoId = null, soloGasto = false }: { gastoId?: number | null; soloGasto?: boolean } = {}) {
	const { db } = locals;
	const f = leer(fd);
	const cosas = leerCosas(f.texto('cosas')).map((c) => (soloGasto ? { ...c, guardar: false } : c));
	if (!cosas.length) throw new ErrorFormulario('Falta decir qué has comprado');
	const fecha = f.fecha('fecha') ?? locals.hoy;
	const proveedor = f.texto('proveedor');
	const dinero = locals.permisos.includes('dinero');
	const vehiculoId = f.idOpcional('vehiculoId');
	if (vehiculoId != null && !veVehiculo(locals.yo, vehiculoId)) throw new ErrorFormulario('Ese vehículo no existe');

	// Primero se comprueba todo; después se escribe (para no dejar media compra apuntada)
	const preparadas = [];
	for (const c of cosas) {
		const a = c.guardar && c.articuloId ? await db.select().from(s.articulos).where(eq(s.articulos.id, c.articuloId)).get() : null;
		if (c.guardar && c.articuloId && !a) throw new ErrorFormulario(`${c.nombre}: ya no está en el inventario`);
		const sitio = c.guardar && c.sitio ? await resolverSitio(db, c.sitio) : null;
		preparadas.push({ ...c, a, sitio });
	}

	const total = f.euros('total') ?? cosas.reduce((t, c) => t + (c.importeCent ?? 0), 0);
	let movimientoId = gastoId;
	if (movimientoId == null && dinero && total > 0) {
		const elegida = f.idOpcional('categoriaId');
		const cat = elegida ? { id: elegida } : await categoriaDeTipo(db, tipoPrincipal(preparadas.map((c) => ({ tipo: c.a?.tipo ?? c.tipo, importeCent: c.importeCent }))));
		const datos = new FormData();
		datos.set('tipo', 'gasto');
		datos.set('importe', (total / 100).toFixed(2).replace('.', ','));
		datos.set('fecha', fecha);
		datos.set('concepto', f.texto('concepto') ?? conceptoCompra(cosas));
		if (cat) datos.set('categoriaId', String(cat.id));
		for (const [k, v] of [['proveedor', proveedor], ['pago', f.texto('pago')], ['notas', f.texto('notas')], ['ivaPct', f.texto('ivaPct')]]) if (k && v) datos.set(k, v);
		movimientoId = await guardarMovimiento(locals, datos, { vehiculoId });
	}

	const guardadas: number[] = [];
	const hecho: s.HechoBot[] = movimientoId && !gastoId ? [{ t: 'movimiento', id: movimientoId }] : [];
	for (const c of preparadas) {
		if (!c.guardar) continue;
		// Un ticket antiguo no pisa el precio de una compra posterior
		const masNuevo = c.a?.valorCent != null && c.a.fechaCompra != null && c.a.fechaCompra > fecha;
		const precio = dinero && c.importeCent && !masNuevo ? { valorCent: Math.round(c.importeCent / c.cantidad), fechaCompra: fecha, ...(proveedor ? { proveedor } : {}) } : {};
		let id: number;
		let antes: Record<string, unknown> | undefined;
		if (c.a) {
			id = c.a.id;
			// La que ya había no se mueve; si no tenía sitio, se le pone
			const sitio = !c.a.muebleId && !c.a.zonaId && c.sitio ? c.sitio : {};
			// Del bote nuevo y del viejo manda el que caduca antes
			const caduca = c.caducidad && (!c.a.caducidad || c.caducidad < c.a.caducidad) ? { caducidad: c.caducidad } : {};
			const { valorCent, fechaCompra, proveedor: tienda, muebleId, nivel, zonaId, contenedorId } = c.a;
			antes = { articuloId: id, valorCent, fechaCompra, proveedor: tienda, muebleId, nivel, zonaId, contenedorId };
			if (Object.keys({ ...precio, ...sitio, ...caduca }).length) await db.update(s.articulos).set({ ...precio, ...sitio, ...caduca }).where(eq(s.articulos.id, id));
		} else {
			const [n] = await db
				.insert(s.articulos)
				.values({
					tipo: c.tipo,
					nombre: c.nombre,
					marca: c.marca,
					categoria: c.categoria,
					fechaCompra: fecha,
					proveedor,
					caducidad: c.tipo === 'herramienta' ? null : c.caducidad,
					medidas: c.tipo === 'herramienta' ? proponerMedidas(c.nombre) : [],
					vehiculoIds: c.tipo === 'recambio' && vehiculoId ? [vehiculoId] : [],
					...precio,
					...(c.sitio ?? {})
				})
				.returning({ id: s.articulos.id });
			id = n.id;
		}
		if (c.a && c.yaContada) {
			guardadas.push(id);
			continue;
		}
		const [st] = await db.insert(s.stock).values({ articuloId: id, fecha, cantidad: c.cantidad, motivo: 'compra', movimientoId }).returning({ id: s.stock.id });
		hecho.push(antes ? { t: 'stock', id: st.id, antes } : { t: 'articulo', id });
		guardadas.push(id);
	}
	const itemId = f.idOpcional('itemId');
	if (itemId) await db.update(s.listaCompra).set({ comprado: true }).where(eq(s.listaCompra.id, itemId));
	return { movimientoId, articuloIds: guardadas, hecho };
}

/** Recuento: lo que está se marca comprobado hoy; lo que falta pasa a «perdida»; lo que se cuenta queda con esa cantidad. */
export async function guardarRecuento(locals: Locals, presentes: number[], faltan: number[], cantidades: { id: number; cantidad: number }[] = []) {
	if (cantidades.length) {
		const actual = existencias(await locals.db.select({ articuloId: s.stock.articuloId, cantidad: s.stock.cantidad }).from(s.stock));
		const ajustes = cantidades.map((c) => ({ articuloId: c.id, cantidad: Math.round((c.cantidad - (actual.get(c.id) ?? 0)) * 1000) / 1000 })).filter((c) => c.cantidad);
		for (let i = 0; i < ajustes.length; i += 15) await locals.db.insert(s.stock).values(ajustes.slice(i, i + 15).map((c) => ({ ...c, fecha: locals.hoy, motivo: 'ajuste' as const, notas: 'Recuento' })));
		presentes = [...new Set([...presentes, ...cantidades.map((c) => c.id)])];
	}
	// Por tandas: D1 no admite más de 100 parámetros por consulta
	await enTandas(presentes, async (p) => {
		await locals.db.update(s.articulos).set({ ultimoRecuento: locals.hoy }).where(inArray(s.articulos.id, p));
		await locals.db
			.update(s.articulos)
			.set({ estado: 'ok' })
			.where(and(inArray(s.articulos.id, p), eq(s.articulos.estado, 'perdida')));
	});
	await enTandas(faltan, async (p) => void (await locals.db.update(s.articulos).set({ estado: 'perdida' }).where(inArray(s.articulos.id, p))));
}

/** Líneas «para comprar» de una avería o una tarea del local: crea las nuevas, quita las borradas y respeta lo ya comprado. */
export async function sincronizarCompras(db: Locals['db'], texto: string, ref: { pendienteId: number; vehiculoId: number } | { tareaLocalId: number }) {
	// Cada línea puede llevar su precio estimado al final: «Kit Bilstein B12 · 750 €»
	const lineas = texto
		.split('\n')
		.map((l) => separarPrecio(l))
		.filter((l) => l.texto)
		.filter((l, i, xs) => xs.findIndex((x) => x.texto.toLocaleLowerCase('es') === l.texto.toLocaleLowerCase('es')) === i);
	const filtro = 'pendienteId' in ref ? eq(s.listaCompra.pendienteId, ref.pendienteId) : eq(s.listaCompra.tareaLocalId, ref.tareaLocalId);
	const existentes = await db.select().from(s.listaCompra).where(filtro);
	const clave = (t: string) => t.toLocaleLowerCase('es');
	const quedan = new Map(lineas.map((l) => [clave(l.texto), l]));
	const borrar = existentes.filter((e) => !quedan.has(clave(e.texto))).map((e) => e.id);
	if (borrar.length) await db.delete(s.listaCompra).where(inArray(s.listaCompra.id, borrar));
	for (const e of existentes) {
		const l = quedan.get(clave(e.texto));
		if (l && l.precioCent !== e.precioEstimadoCent) await db.update(s.listaCompra).set({ precioEstimadoCent: l.precioCent }).where(eq(s.listaCompra.id, e.id));
	}
	const ya = new Set(existentes.map((e) => clave(e.texto)));
	const nuevas = lineas.filter((l) => !ya.has(clave(l.texto)));
	if (nuevas.length) await db.insert(s.listaCompra).values(nuevas.map((l) => ({ texto: l.texto, precioEstimadoCent: l.precioCent, ...ref })));
}

/** Al cerrar una avería o tarea, lo que no se llegó a comprar sale de la lista. */
export async function cerrarCompras(db: Locals['db'], ref: { pendienteId: number } | { tareaLocalId: number }) {
	const filtro = 'pendienteId' in ref ? eq(s.listaCompra.pendienteId, ref.pendienteId) : eq(s.listaCompra.tareaLocalId, ref.tareaLocalId);
	await db.delete(s.listaCompra).where(and(filtro, eq(s.listaCompra.comprado, false)));
}

/** Lo dictado al abrir una caja: cada cosa queda en ese sitio y con lo contado. */
export async function guardarLoQueHay(locals: Locals, dicho: SitioCompra, cosas: CosaDictada[]): Promise<s.HechoBot[]> {
	const { db } = locals;
	const [sitio, todos] = await Promise.all([resolverSitio(db, dicho), cargarInventario(db)]);
	const articulos = todos.filter((x) => x.estado !== 'baja');
	const hecho: s.HechoBot[] = [];
	for (const c of cosas) {
		const ya = articuloExistente({ nombre: c.nombre, marca: null }, articulos);
		const aqui = ya && ya.muebleId === sitio.muebleId && (dicho.nivel == null || ya.nivel === sitio.nivel);
		// Si había una sola y aparece una sola, es la misma, que estaba en otro sitio. Si hay más, son otras
		if (ya && (aqui || (!ya.muebleId && !ya.zonaId) || (ya.cantidad <= 1 && (c.cantidad ?? 1) <= 1))) {
			const antes = { articuloId: ya.id, muebleId: ya.muebleId, nivel: ya.nivel, zonaId: ya.zonaId, contenedorId: ya.contenedorId, ultimoRecuento: ya.ultimoRecuento };
			await db.update(s.articulos).set({ ...(aqui && !dicho.contenedorId ? {} : sitio), ultimoRecuento: locals.hoy }).where(eq(s.articulos.id, ya.id));
			const [st] = await db.insert(s.stock).values({ articuloId: ya.id, fecha: locals.hoy, cantidad: c.cantidad == null ? 0 : c.cantidad - ya.cantidad, motivo: 'ajuste' }).returning({ id: s.stock.id });
			hecho.push({ t: 'stock', id: st.id, antes });
			continue;
		}
		const que = describirCompra(c.nombre, articulos);
		const [n] = await db
			.insert(s.articulos)
			.values({ ...que, nombre: c.nombre, medidas: que.tipo === 'herramienta' ? proponerMedidas(c.nombre) : [], ultimoRecuento: locals.hoy, ...sitio })
			.returning({ id: s.articulos.id });
		if (c.cantidad != null) await db.insert(s.stock).values({ articuloId: n.id, fecha: locals.hoy, cantidad: c.cantidad, motivo: 'alta' });
		hecho.push({ t: 'articulo', id: n.id });
	}
	return hecho;
}

/** Después de ordenar: cada cosa a su sitio nuevo. Si allí ya había otra igual, se juntan en una sola ficha. */
export async function reubicar(locals: Locals, cambios: { articuloId: number; sitio: SitioCompra; unir: number | null }[]): Promise<s.HechoBot[]> {
	const { db } = locals;
	const todos = new Map((await cargarInventario(db)).map((a) => [a.id, a]));
	const hecho: s.HechoBot[] = [];
	for (const c of cambios) {
		const a = todos.get(c.articuloId);
		if (!a) continue;
		const { muebleId, nivel, zonaId, contenedorId, estado, notas } = a;
		const igual = c.unir ? todos.get(c.unir) : null;
		if (igual) {
			const [mas] = await db.insert(s.stock).values({ articuloId: igual.id, fecha: locals.hoy, cantidad: a.cantidad, motivo: 'ajuste' }).returning({ id: s.stock.id });
			hecho.push({ t: 'stock', id: mas.id, antes: { articuloId: igual.id, notas: igual.notas } });
			const [menos] = await db.insert(s.stock).values({ articuloId: a.id, fecha: locals.hoy, cantidad: -a.cantidad, motivo: 'ajuste' }).returning({ id: s.stock.id });
			await db.update(s.articulos).set({ estado: 'baja', notas: [notas, `Junto con la otra igual al ordenar (${locals.hoy})`].filter(Boolean).join('\n') }).where(eq(s.articulos.id, a.id));
			hecho.push({ t: 'stock', id: menos.id, antes: { articuloId: a.id, estado, notas } });
		} else {
			await db.update(s.articulos).set(await resolverSitio(db, c.sitio)).where(eq(s.articulos.id, a.id));
			hecho.push({ t: 'mover_articulo', id: a.id, antes: { muebleId, nivel, zonaId, contenedorId } });
		}
	}
	return hecho;
}

/** «Queda un rollo», «he usado dos», «se ha roto»: la cantidad y el estado de una cosa, para poder deshacerlo. */
export async function ajustarArticulo(locals: Locals, c: { articuloId: number; quedan?: number | null; gastadas?: number | null; estado?: s.Articulo['estado'] }): Promise<s.HechoBot[]> {
	const { db } = locals;
	const a = (await cargarInventario(db)).find((x) => x.id === c.articuloId);
	if (!a) throw new Error('Ya no está en el inventario');
	const quedan = c.quedan ?? (c.gastadas ? Math.max(0, a.cantidad - c.gastadas) : c.estado === 'baja' ? 0 : a.cantidad);
	const cantidad = Math.round((quedan - a.cantidad) * 1000) / 1000;
	const cambios = c.estado ? { estado: c.estado } : { ultimoRecuento: locals.hoy };
	const [st] = await db.insert(s.stock).values({ articuloId: a.id, fecha: locals.hoy, cantidad, motivo: c.gastadas ? 'uso' : 'ajuste' }).returning({ id: s.stock.id });
	await db.update(s.articulos).set(cambios).where(eq(s.articulos.id, a.id));
	return [{ t: 'stock', id: st.id, antes: { articuloId: a.id, estado: a.estado, ultimoRecuento: a.ultimoRecuento } }];
}
