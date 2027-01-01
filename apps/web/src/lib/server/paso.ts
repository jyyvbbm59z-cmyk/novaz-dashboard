// Lo que está de paso en el taller: piezas compradas que esperan a montarse, cosas de casa y lo que hay que devolver.
// Entra siempre con un sitio y un último día, y sale diciendo qué ha sido de ello.
import { describirUbicacion, faltanEnFaena, plazoMontar, type SitioCompra } from '@novaz/core';
import * as s from '@novaz/core/schema';
import { MOTIVOS_PASO, type MotivoPaso } from '@novaz/core/schema';
import { and, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { ErrorFormulario, leer } from './form';
import { cargarPlano, sitioDeFormulario } from './ubicaciones';
import { soloVisibles } from './usuarios';

type Locals = App.Locals;
type Db = Locals['db'];

const cuanto = async (db: Db, articuloId: number) => (await db.select({ n: sql<number>`coalesce(sum(${s.stock.cantidad}), 0)` }).from(s.stock).where(eq(s.stock.articuloId, articuloId)).get())?.n ?? 0;

/** El sitio del formulario, obligatorio: sin él, lo de paso es justo lo que se pierde. */
export async function sitioObligatorio(db: Db, fd: FormData): Promise<SitioCompra> {
	const sitio = await sitioDeFormulario(db, fd);
	if (!sitio.muebleId && !sitio.zonaId) throw new ErrorFormulario('Di dónde lo dejas');
	return sitio as SitioCompra;
}

/** «Dejo algo aquí»: una cosa que no es del taller, con su sitio y su último día. */
export async function dejar(locals: Locals, fd: FormData) {
	const { db, hoy } = locals;
	const f = leer(fd);
	const nombre = f.obligatorio('nombre', 'qué dejas');
	const paso: MotivoPaso = MOTIVOS_PASO.find((m) => m === f.texto('paso')) ?? 'casa';
	const hasta = f.fecha('hasta');
	if (!hasta) throw new ErrorFormulario('Di hasta cuándo se queda');
	if (hasta < hoy) throw new ErrorFormulario('Ese día ya ha pasado');
	const sitio = await sitioObligatorio(db, fd);
	const [a] = await db
		.insert(s.articulos)
		.values({ tipo: paso === 'montar' ? 'recambio' : 'consumible', nombre, paso, hasta, notas: f.texto('notas'), ...sitio })
		.returning({ id: s.articulos.id });
	await db.insert(s.stock).values({ articuloId: a.id, fecha: hoy, cantidad: 1, motivo: 'alta' });
	return a.id;
}

async function elDePaso(db: Db, id: number) {
	const a = await db.select().from(s.articulos).where(and(eq(s.articulos.id, id), isNotNull(s.articulos.paso))).get();
	if (!a) throw new ErrorFormulario('Eso ya no está de paso');
	return a;
}

export async function alargar(locals: Locals, id: number, hasta: string | null) {
	await elDePaso(locals.db, id);
	if (!hasta || hasta < locals.hoy) throw new ErrorFormulario('Elige un día que no haya pasado');
	await locals.db.update(s.articulos).set({ hasta }).where(eq(s.articulos.id, id));
}

/** Ya no está: se ha montado, se ha devuelto o se ha ido a casa. */
export async function salir(locals: Locals, id: number) {
	const { db, hoy } = locals;
	const a = await elDePaso(db, id);
	const n = await cuanto(db, id);
	if (n > 0) await db.insert(s.stock).values({ articuloId: id, fecha: hoy, cantidad: -n, motivo: 'uso', notas: a.paso === 'montar' ? 'Montado' : 'Se ha ido del taller' });
	await db.update(s.articulos).set({ paso: null, hasta: null, estado: 'baja' }).where(eq(s.articulos.id, id));
}

/** Se queda a vivir en el taller: pasa al inventario normal. */
export async function quedarse(locals: Locals, id: number) {
	await elDePaso(locals.db, id);
	await locals.db.update(s.articulos).set({ paso: null, hasta: null }).where(eq(s.articulos.id, id));
}

/** El día puesto para arreglar una avería: el de la faena abierta que la lleva. */
export async function diaDeFaena(db: Db, pendienteId: number) {
	const abiertas = await db.select({ fecha: s.faenas.fecha, ids: s.faenas.pendienteIds }).from(s.faenas).where(isNull(s.faenas.cerrada));
	return abiertas.find((x) => x.ids.includes(pendienteId))?.fecha ?? null;
}

/** Una pieza recién comprada, guardada hasta que se monte. */
export async function guardarPieza(
	locals: Locals,
	o: { nombre: string; cantidad: number; unidad: string; importeCent: number | null; fecha: string; proveedor: string | null; vehiculoId: number | null; pendienteId: number | null; movimientoId: number | null; sitio: SitioCompra; paraQue: string | null }
) {
	const { db, hoy } = locals;
	const [a] = await db
		.insert(s.articulos)
		.values({
			tipo: 'recambio',
			nombre: o.nombre,
			unidad: o.unidad,
			valorCent: o.importeCent ? Math.round(o.importeCent / o.cantidad) : null,
			fechaCompra: o.fecha,
			proveedor: o.proveedor,
			vehiculoIds: o.vehiculoId ? [o.vehiculoId] : [],
			pendienteId: o.pendienteId,
			paso: 'montar',
			hasta: plazoMontar(hoy, o.pendienteId ? await diaDeFaena(db, o.pendienteId) : null),
			notas: o.paraQue ? `Para: ${o.paraQue}` : null,
			...o.sitio
		})
		.returning({ id: s.articulos.id });
	await db.insert(s.stock).values({ articuloId: a.id, fecha: o.fecha, cantidad: o.cantidad, motivo: 'compra', movimientoId: o.movimientoId });
	return a.id;
}

/** Lo que se acaba de comprar para una avería deja de faltar en la faena que la lleva (null: ya está puesto, no hay que sacarlo). */
export async function compradoParaFaena(db: Db, pendienteId: number, texto: string, articuloId: number | null) {
	const abiertas = await db.select().from(s.faenas).where(isNull(s.faenas.cerrada));
	for (const f of abiertas) {
		if (!f.pendienteIds.includes(pendienteId)) continue;
		const suya = (l: s.Faena['lineas'][number]) => l.clase === 'recambio' && l.articuloId == null && l.texto === texto;
		if (!f.lineas.some(suya)) continue;
		const lineas = articuloId ? f.lineas.map((l) => (suya(l) ? { ...l, articuloId } : l)) : f.lineas.filter((l) => !suya(l));
		await db.update(s.faenas).set({ lineas }).where(eq(s.faenas.id, f.id));
	}
}

/**
 * La avería está arreglada: sus piezas dejan de estar de paso. Con `gastar`, las que siguen ahí se dan por montadas
 * (salvo que ya se haya dicho cuánto se ha usado); lo que sobra se queda de repuesto.
 */
export async function cerrarPiezas(db: Db, pendienteId: number, entradaId: number, fecha: string, gastar: boolean) {
	const piezas = await db.select({ id: s.articulos.id }).from(s.articulos).where(and(eq(s.articulos.pendienteId, pendienteId), isNotNull(s.articulos.paso)));
	for (const { id } of piezas) {
		let queda = await cuanto(db, id);
		if (gastar && queda > 0 && !(await db.select({ id: s.stock.id }).from(s.stock).where(and(eq(s.stock.articuloId, id), eq(s.stock.entradaId, entradaId))).get())) {
			await db.insert(s.stock).values({ articuloId: id, fecha, cantidad: -queda, motivo: 'uso', entradaId });
			queda = 0;
		}
		await db.update(s.articulos).set({ paso: null, hasta: null, ...(queda <= 0 ? { estado: 'baja' as const } : {}) }).where(eq(s.articulos.id, id));
	}
}

/** La avería se descarta: la pieza comprada ya no se va a montar, toca devolverla. */
export async function piezasParaDevolver(db: Db, pendienteId: number) {
	await db.update(s.articulos).set({ paso: 'devolver' }).where(and(eq(s.articulos.pendienteId, pendienteId), eq(s.articulos.paso, 'montar')));
}

/** De cada avería: qué piezas la esperan (y dónde) y qué día está puesto. */
export async function arreglosEnMarcha(locals: Locals, pendIds: number[]) {
	if (!pendIds.length || !locals.permisos.includes('inventario')) return { piezas: [], dias: {} };
	const { db } = locals;
	const [piezas, faenas, plano] = await Promise.all([
		db.select().from(s.articulos).where(and(eq(s.articulos.paso, 'montar'), inArray(s.articulos.pendienteId, pendIds))),
		db.select({ id: s.faenas.id, fecha: s.faenas.fecha, pendienteIds: s.faenas.pendienteIds }).from(s.faenas).where(isNull(s.faenas.cerrada)),
		cargarPlano(db)
	]);
	return {
		piezas: piezas.map((a) => ({ id: a.id, pendienteId: a.pendienteId, nombre: a.nombre, codigo: describirUbicacion(a, plano.zonas, plano.muebles, plano.contenedores).codigo })),
		dias: Object.fromEntries(faenas.flatMap((f) => f.pendienteIds.map((p) => [p, { faenaId: f.id, fecha: f.fecha }]))) as Record<number, { faenaId: number; fecha: string | null }>
	};
}

/** Una pieza con su trabajo ya puesto en un día no se repite: sale con él. */
export const sinTrabajo = (faenas: Pick<s.Faena, 'fecha' | 'pendienteIds'>[]) => (a: { paso: MotivoPaso | null; pendienteId: number | null }) =>
	a.paso !== 'montar' || !faenas.some((f) => f.fecha && a.pendienteId && f.pendienteIds.includes(a.pendienteId));

/** Para la agenda: los trabajos con día puesto y lo que está de paso. */
export async function conFecha(locals: Locals) {
	if (!locals.permisos.includes('inventario')) return { faenas: [], paso: [] };
	const { db } = locals;
	const [faenas, paso, vehiculos] = await Promise.all([
		db.select().from(s.faenas).where(and(isNull(s.faenas.cerrada), isNotNull(s.faenas.fecha))),
		db.select({ id: s.articulos.id, nombre: s.articulos.nombre, paso: s.articulos.paso, hasta: s.articulos.hasta, pendienteId: s.articulos.pendienteId }).from(s.articulos).where(and(isNotNull(s.articulos.paso), ne(s.articulos.estado, 'baja'))),
		db.select({ id: s.vehiculos.id, alias: s.vehiculos.alias }).from(s.vehiculos)
	]);
	const CONTEXTO: Record<MotivoPaso, string> = { montar: 'Último día para montarlo', casa: 'Se va a casa', devolver: 'Último día para devolverlo' };
	return {
		faenas: soloVisibles(locals.yo, faenas, (f) => f.vehiculoId).map((f) => ({ id: f.id, titulo: f.titulo, vehiculo: vehiculos.find((v) => v.id === f.vehiculoId)?.alias ?? null, fecha: f.fecha, faltan: faltanEnFaena(f.lineas) })),
		paso: paso.filter(sinTrabajo(faenas)).map((a) => ({ id: a.id, nombre: a.nombre, hasta: a.hasta, contexto: CONTEXTO[a.paso!] }))
	};
}
