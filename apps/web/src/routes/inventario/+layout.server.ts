import * as s from '@novaz/core/schema';
import { desc, eq, isNull } from 'drizzle-orm';
import { adjuntosDe } from '$lib/server/adjuntos';
import { cargarInventario } from '$lib/server/inventario';
import { cargarPlano } from '$lib/server/ubicaciones';
import { veVehiculo } from '$lib/server/usuarios';
import { describirUbicacion, herramientasFuera } from '@novaz/core';

export const load = async ({ locals }) => {
	const [inventario, plano, controles, faenas] = await Promise.all([
		cargarInventario(locals.db),
		cargarPlano(locals.db),
		locals.db.select().from(s.controles).orderBy(desc(s.controles.fecha), desc(s.controles.id)),
		locals.db.select().from(s.faenas).where(isNull(s.faenas.cerrada))
	]);
	// Cada artículo con su sitio descrito: código «Z1·E2·3» y texto
	const articulos = inventario.map((a) => ({ ...a, sitio: describirUbicacion(a, plano.zonas, plano.muebles, plano.contenedores) }));
	const movs = await locals.db
		.select({ m: s.stock, vehiculo: s.vehiculos.alias, entrada: s.entradas.titulo })
		.from(s.stock)
		.leftJoin(s.entradas, eq(s.stock.entradaId, s.entradas.id))
		.leftJoin(s.vehiculos, eq(s.entradas.vehiculoId, s.vehiculos.id))
		.orderBy(desc(s.stock.fecha), desc(s.stock.id))
		.limit(1000);
	const historial: Record<number, { id: number; fecha: string; cantidad: number; motivo: string; notas: string | null; detalle: string | null }[]> = {};
	for (const { m, vehiculo, entrada } of movs)
		(historial[m.articuloId] ??= []).push({ id: m.id, fecha: m.fecha, cantidad: m.cantidad, motivo: m.motivo, notas: m.notas, detalle: entrada ? `${entrada}${vehiculo ? ` · ${vehiculo}` : ''}` : null });
	const unicos = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => Boolean(x)))].sort((a, b) => a.localeCompare(b, 'es'));
	return {
		articulos,
		controles,
		/** Lo que está fuera de su sitio porque salió para una faena abierta. */
		fuera: Object.fromEntries(herramientasFuera(faenas.map((f) => (f.vehiculoId && !veVehiculo(locals.yo, f.vehiculoId) ? { ...f, titulo: 'otra persona' } : f)))) as Record<number, { faenaId: number; titulo: string }>,
		plano,
		historial,
		fotosInv: await adjuntosDe(locals.db, 'articulo', articulos.map((a) => a.id)),
		categoriasInv: unicos(articulos.map((a) => a.categoria)),
		ubicaciones: unicos(articulos.map((a) => a.ubicacion))
	};
};
